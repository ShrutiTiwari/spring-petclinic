// Assessment layer. Pure functions only: no DOM, no fetch.
// Turns extracted evidence into policy-backed judgements using config/policy-rules.json.

export const STATE = Object.freeze({
  GOOD: 'Good',
  ATTENTION: 'Needs Attention',
  POOR: 'Poor',
  NOT_ASSESSED: 'Not Assessed',
  NOT_APPLICABLE: 'Not Applicable',
});

export const CONFIDENCE = Object.freeze({
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low',
  INSUFFICIENT: 'Insufficient',
});

// Each evaluator receives (parameters, input) and returns { state, reason }.
// Missing input never yields a passing state (policy §3).
const EVALUATORS = {
  'test-execution'(parameters, input) {
    if (!input || !input.available) {
      return { state: STATE.NOT_ASSESSED, reason: 'No valid test results were found.' };
    }
    if (!input.executed) {
      return { state: STATE.NOT_ASSESSED, reason: 'Test reports exist but no test executed.' };
    }
    const broken = (input.failures || 0) + (input.errors || 0);
    if (broken > 0) {
      return { state: STATE.POOR, reason: `${broken} executed test(s) failed or errored.` };
    }
    return { state: STATE.GOOD, reason: `All ${input.executed} executed tests passed.` };
  },

  'count-maximum'(parameters, input) {
    if (!input || !input.available || typeof input.value !== 'number') {
      return { state: STATE.NOT_ASSESSED, reason: 'No valid measurement was found.' };
    }
    const limit = parameters.goodAtMost ?? 0;
    if (input.value <= limit) {
      return { state: STATE.GOOD, reason: `Value ${input.value} is at most ${limit}.` };
    }
    return { state: parameters.otherwise || STATE.ATTENTION, reason: `Value ${input.value} exceeds ${limit}.` };
  },

  'health-status'(parameters, input) {
    if (!input || !input.available || !input.status) {
      return { state: STATE.NOT_ASSESSED, reason: 'No current health information was found.' };
    }
    if (parameters.good.includes(input.status)) {
      return { state: STATE.GOOD, reason: `The application reports ${input.status}.` };
    }
    if (parameters.poor.includes(input.status)) {
      return { state: STATE.POOR, reason: `The application reports ${input.status}.` };
    }
    return { state: STATE.NOT_ASSESSED, reason: `The reported status '${input.status}' does not say whether the application is healthy.` };
  },

  'external-suite-execution'(parameters, input) {
    if (!input || !input.available) {
      return { state: STATE.NOT_ASSESSED, reason: 'No valid test results were found.' };
    }
    if (!input.found) {
      return { state: STATE.ATTENTION, reason: 'No test class for this database was found in the test reports.' };
    }
    if ((input.failures || 0) + (input.errors || 0) > 0) {
      return { state: STATE.POOR, reason: 'Database integration tests failed or errored.' };
    }
    if (!input.executed) {
      return { state: STATE.ATTENTION, reason: 'All database integration tests were skipped or aborted.' };
    }
    if ((input.skipped || 0) > 0) {
      return { state: STATE.ATTENTION, reason: `${input.skipped} database integration test(s) were skipped or aborted.` };
    }
    return { state: STATE.GOOD, reason: `${input.executed} database integration test(s) executed and passed.` };
  },

  'threshold-bands'(parameters, input) {
    if (!input || !input.available || typeof input.value !== 'number' || Number.isNaN(input.value)) {
      return { state: STATE.NOT_ASSESSED, reason: 'No valid measurement was found.' };
    }
    const shown = Number(input.value.toFixed(2)); // the exact value is judged
    const lowerIsBetter = parameters.direction === 'lower-is-better';
    for (const band of parameters.bands || []) {
      const matches = lowerIsBetter
        ? band.max === undefined || input.value <= band.max
        : band.min === undefined || input.value >= band.min;
      if (matches) {
        const bound = lowerIsBetter ? band.max : band.min;
        const reason = bound === undefined
          ? `Value ${shown} falls outside all better bands.`
          : `Value ${shown} is ${lowerIsBetter ? 'at most' : 'at least'} ${bound}.`;
        return { state: band.state, reason };
      }
    }
    return { state: STATE.NOT_ASSESSED, reason: 'No band matched.' };
  },
};

export function availableEvaluators() {
  return Object.keys(EVALUATORS);
}

export function createPolicyEngine(config) {
  const levels = config.confidence.levels;
  const lensById = new Map(config.lenses.map((lens) => [lens.id, lens]));

  function rule(ruleId) {
    const definition = config.rules[ruleId];
    if (!definition) {
      throw new Error(`Unknown policy rule: ${ruleId}`);
    }
    return definition;
  }

  function evaluate(ruleId, input) {
    const definition = rule(ruleId);
    const evaluator = EVALUATORS[definition.evaluator];
    if (!evaluator) {
      throw new Error(`Unknown evaluator '${definition.evaluator}' for rule ${ruleId}`);
    }
    const { state, reason } = evaluator(definition.parameters || {}, input);
    return {
      state,
      reason,
      rule: {
        id: ruleId,
        text: definition.text,
        caveat: definition.caveat,
        policyType: definition.policyType,
        policyRef: definition.policyRef,
      },
      lens: definition.lens,
    };
  }

  // evidenceKind: direct | source-scan | log-derived | missing
  // freshness: current | partial | unknown | stale
  // caveats: contextual information that is missing (policy §6 "Medium")
  function confidence(evidenceKind, freshness, caveats = []) {
    const row = config.confidence.matrix[evidenceKind] || config.confidence.matrix.missing;
    let level = row[freshness] || row.unknown;
    const reasons = [`${evidenceKind} evidence, freshness ${freshness}`];
    // Policy §6: "Medium — evidence supports the judgement, but important contextual
    // information is missing". A caveat therefore caps confidence at Medium.
    if (config.confidence.downgradeForContextCaveats && caveats.length > 0) {
      if (level === CONFIDENCE.HIGH) {
        level = CONFIDENCE.MEDIUM;
      }
      reasons.push(...caveats);
    }
    return { level, reasons, definition: config.confidence.definitions[level] };
  }

  function lens(id) {
    return lensById.get(id);
  }

  /** Policy §3: what stale or unreliable evidence does to a judgement. */
  function qualify(assessment, { stale = false, unreliable = false } = {}) {
    if (assessment.state === STATE.NOT_ASSESSED) {
      return assessment;
    }
    if (stale) {
      return { ...assessment, state: STATE.NOT_ASSESSED, reason: `Stale evidence cannot support a current judgement. Observed in the old run: ${assessment.reason}` };
    }
    if (unreliable && assessment.state === STATE.GOOD) {
      return { ...assessment, state: STATE.NOT_ASSESSED, reason: `Part of the evidence is unreadable or inconsistent, so a pass cannot be confirmed. Readable part: ${assessment.reason}` };
    }
    return assessment;
  }

  function category(state) {
    return config.ranking.categoryByState[state] || 'observation';
  }

  /** Impact, severity and actionability (policy §7) for a rule-based finding. */
  function rate(ruleId, state) {
    const definition = rule(ruleId);
    return {
      impact: definition.impact,
      actionability: definition.actionability,
      severity: definition.severityByState?.[state] || config.ranking.defaultSeverityByState[state] || 'None',
      riskClass: definition.riskClass || null,
    };
  }

  function isPrecedenceRisk(finding) {
    const { severity, riskClasses } = config.ranking.precedence;
    return category(finding.state) === 'risk' && finding.severity === severity && riskClasses.includes(finding.riskClass);
  }

  // Findings are compared criterion by criterion (policy §7); there is no combined score.
  function rank(findings) {
    const ranking = config.ranking;
    const keys = {
      precedence: (f) => (isPrecedenceRisk(f) ? 0 : 1),
      category: (f) => indexOrEnd(ranking.categoryOrder, category(f.state)),
      impact: (f) => indexOrEnd(ranking.impactOrder, f.impact),
      severity: (f) => indexOrEnd(ranking.severityOrder, f.severity),
      confidence: (f) => indexOrEnd(levels, f.confidence?.level),
      actionability: (f) => indexOrEnd(ranking.actionabilityOrder, f.actionability),
      lensRank: (f) => lens(f.lens)?.rank ?? 99,
      rulePriority: (f) => config.rules[f.rule?.id]?.priority ?? 99,
    };
    const order = ranking.order.map((name) => keys[name]);
    return [...findings].sort((a, b) => order.reduce((difference, key) => difference || key(a) - key(b), 0));
  }

  // Pareto: show roughly the top fraction of measured metrics, never fewer than the minimum.
  function paretoCount(metricCount) {
    const fraction = config.ranking.paretoFraction;
    return Math.max(config.ranking.minimumFindings, Math.ceil(metricCount * fraction));
  }

  return { rule, evaluate, confidence, lens, lenses: config.lenses, qualify, category, rate, isPrecedenceRisk, rank, paretoCount };
}

function indexOrEnd(list, value) {
  const index = list.indexOf(value);
  return index === -1 ? list.length : index;
}
