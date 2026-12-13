// Builds the assessment model once per page load. It is the single source of findings,
// gaps and lens status: views only present it and never calculate their own.

import { lensEvidenceState, resolveSignals } from './evidence-state.js';
import { fromManual, groupFindings, rankGaps } from './findings.js';
import { referenceLocation } from './evidence-client.js';
import { verifyReference } from './manual.js';
import { resolveReports } from './reports.js';
import { createKnowledge, parseCatalogue } from './knowledge.js';
import { createPolicyEngine } from './policy-engine.js';
import { href } from './router.js';

export async function loadAssessment(client, modules) {
  const [policyConfig, testing, reportsConfig, overview, education, manual, manifest, catalogueText, runtime] = await Promise.all([
    client.ui('config/policy-rules.json'),
    client.ui('config/testing-lens.json'),
    client.ui('config/reports.json'),
    client.ui('config/overview.json'),
    client.ui('knowledge/education.json'),
    client.ui('knowledge/manual-findings.json'),
    client.manifest(),
    client.artifact('metrics-catalogue'),
    client.runtime(),
  ]);
  if (!policyConfig || !testing || !reportsConfig || !overview || !education) {
    throw new Error('The dashboard configuration could not be loaded. Is the application running with the dev profile from the project root?');
  }

  const policy = createPolicyEngine(policyConfig);
  const context = {
    client,
    manifest,
    runtime,
    policy,
    knowledge: createKnowledge(parseCatalogue(catalogueText || ''), education),
    reports: resolveReports(reportsConfig, manifest, runtime),
    config: { policy: policyConfig, testing, reports: reportsConfig, overview },
  };

  const [manualFindings, lensRuns] = await Promise.all([
    loadManualFindings(manual, client, policyConfig),
    Promise.all(policy.lenses.map((lens) => runLens(lens, modules[lens.id], context))),
  ]);

  const findings = groupFindings([...lensRuns.flatMap((run) => run.findings), ...manualFindings], policy);
  const gaps = rankGaps([...findings.gaps.map(findingAsGap), ...lensRuns.flatMap((run) => run.gaps)], policy, policyConfig);
  const lenses = lensRuns.map((run) => lensModel(run, findings, gaps));

  return {
    context,
    assessedAt: new Date().toISOString(),
    findings,
    gaps,
    lenses,
    measuredMetricCount: lensRuns.reduce((sum, run) => sum + run.measuredMetricCount, 0),
    notices: notices({ manifest, manual, catalogueText, runtime }),
  };
}

// A lens that throws degrades to an error on its own view; everything else still works.
async function runLens(lens, module, context) {
  const signals = resolveSignals(lens, context.manifest, context.runtime);
  const run = { lens, module: module || null, result: null, error: null, signals, findings: [], gaps: [], headlines: [], measuredMetricCount: 0, evidenceState: lensEvidenceState(signals) };
  if (module) {
    try {
      const result = await module.collect(context);
      const own = module.summary(result);
      // Signals the lens does not turn into findings stay visible as gaps.
      const open = signals.filter((signal) => !module.judges?.includes(signal.id));
      return { ...run, result, evidenceState: lensEvidenceState(open), ...own, signals: open, gaps: [...own.gaps, ...signalGaps(lens, open)] };
    } catch (error) {
      const failure = { id: `${lens.id}.error`, lens: lens.id, title: `${lens.title} could not be assessed`, impact: 'High', evidenceState: 'incomplete', reason: error.message, href: href(['lenses', lens.id]) };
      return { ...run, error, evidenceState: 'incomplete', gaps: [failure] };
    }
  }
  return { ...run, gaps: signalGaps(lens, signals) };
}

function signalGaps(lens, signals) {
  return signals.map((signal) => ({ ...signal, title: signal.label, href: href(['lenses', lens.id]) }));
}

async function loadManualFindings(manual, client, policyConfig) {
  return Promise.all((manual?.findings || []).map(async (finding) => {
    const verification = await Promise.all(finding.references.map(async (reference) => {
      const response = await client.text(referenceLocation(reference).url);
      return verifyReference(response.ok ? response.body : null, reference);
    }));
    return fromManual(finding, verification, manual, policyConfig.confidence.definitions);
  }));
}

function findingAsGap(finding) {
  return { id: finding.id, lens: finding.lens, title: finding.title, learn: finding.metricKey, impact: finding.impact, evidenceState: finding.evidenceState, reason: finding.stateReason, href: href(['findings', finding.id]) };
}

function lensModel(run, findings, gaps) {
  const own = (items) => items.filter((item) => item.lens === run.lens.id);
  const judged = run.findings.filter((finding) => finding.lens === run.lens.id && finding.state !== 'Not Assessed').length;
  return {
    ...run,
    // Three separate measures (specification section 2): whether the dashboard reads this lens,
    // how much of its evidence supports a judgement, and what that evidence says.
    implemented: Boolean(run.module) && !run.error,
    coverage: { judged, total: judged + own(gaps).length },
    // Assessed means tool evidence led to at least one judgement, not that a module exists.
    assessed: run.findings.some((finding) => finding.state !== 'Not Assessed'),
    risks: own(findings.risks),
    strengths: own(findings.strengths),
    observations: own(findings.observations),
    gaps: own(gaps),
  };
}

function notices({ manifest, manual, catalogueText, runtime }) {
  return [
    manifest ? null : 'The evidence manifest could not be loaded, so all build reports are treated as not collected.',
    manifest && !manifest.sources ? 'The running application predates the source inventory, so uncommitted changes cannot be detected. Restart it to enable this check.' : null,
    manual ? null : 'The manual findings could not be loaded.',
    catalogueText ? null : 'The metrics catalogue could not be loaded, so explanations are incomplete.',
    runtime.endpoints ? null : 'The Actuator index is unreachable, so live evidence is treated as not collected.',
  ].filter(Boolean);
}
