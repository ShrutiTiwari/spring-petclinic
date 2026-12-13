// Unified finding model (pure). Automated and manual findings share one shape and one
// ranking; `type` preserves where the evidence came from.
//
// { id, type: 'automated'|'manual', lens, title, value, state, stateReason, rule, evidence,
//   evidenceState, confidence, impact, severity, actionability, riskClass, ratingRationale,
//   investigate, reportLink, metricKey, provenance?, references?, verification? }

import { EVIDENCE } from './evidence-state.js';
import { REFERENCE_STATUS, summariseVerification } from './manual.js';

const INVALID_REFERENCES = {
  [REFERENCE_STATUS.MOVED]: [EVIDENCE.STALE, 'The cited code has moved since the review.'],
  [REFERENCE_STATUS.DRIFTED]: [EVIDENCE.STALE, 'The cited code has changed since the review.'],
  [REFERENCE_STATUS.UNAVAILABLE]: [EVIDENCE.INCOMPLETE, 'At least one cited source could not be read.'],
};

/**
 * @param {object} finding        entry of knowledge/manual-findings.json
 * @param {object[]} verification one verifyReference result per reference
 * @param {object} review         { reviewedOn, reviewedBy } defaults for the file
 * @param {object} definitions    confidence definitions from the policy
 */
export function fromManual(finding, verification, review, definitions) {
  const status = summariseVerification(verification);
  const invalid = INVALID_REFERENCES[status];
  const level = invalid ? 'Insufficient' : finding.confidence;
  const judged = Boolean(finding.state);
  return {
    id: finding.id,
    type: 'manual',
    kind: finding.kind,
    lens: finding.lens,
    title: finding.title,
    value: finding.statement,
    state: judged && invalid ? 'Not Assessed' : (finding.state || null),
    stateReason: judged && invalid ? `${invalid[1]} Review it again before relying on it. Original judgement: ${finding.state}. ${finding.implication}` : finding.implication,
    rule: {
      id: null,
      text: finding.policyRule || 'No assessment rule applies: recorded for understanding, not judged.',
      policyType: judged ? 'Manual review against the policy' : 'Observation',
    },
    evidence: [`Reviewed ${finding.reviewedOn || review.reviewedOn} by ${review.reviewedBy}.`],
    evidenceState: invalid ? invalid[0] : (judged ? EVIDENCE.ASSESSED : EVIDENCE.NO_RULE),
    confidence: { level, definition: definitions[level], reasons: [invalid ? invalid[1] : 'Every source reference still matches the current code.'] },
    impact: finding.impact || null,
    severity: finding.severity || null,
    actionability: finding.actionability || null,
    riskClass: finding.riskClass || null,
    ratingRationale: finding.ratingRationale || null,
    investigate: finding.investigate || [],
    reportLink: null,
    metricKey: null,
    references: finding.references.map((reference, index) => ({ ...reference, verification: verification[index] })),
    verification: status,
  };
}

/** A finding produced by a policy rule. `assessment` is the result of policy.evaluate. */
export function automatedFinding({ id, metricKey, metricName, value, assessment, evidence, evidenceState, confidence, investigate, reportLink, policy, provenance }) {
  return {
    id,
    type: 'automated',
    provenance: provenance || 'build-snapshot',
    lens: assessment.lens,
    metricKey,
    title: metricName,
    value,
    state: assessment.state,
    stateReason: assessment.reason,
    rule: assessment.rule,
    ...policy.rate(assessment.rule.id, assessment.state),
    evidence,
    evidenceState,
    // Policy §6: without a defensible judgement, confidence is Insufficient.
    confidence: assessment.state === 'Not Assessed' ? policy.confidence('missing', 'unknown', confidence.reasons.slice(1)) : confidence,
    investigate,
    reportLink,
  };
}

/** Rank once, then split into the groups the policy says to present separately. */
export function groupFindings(findings, policy) {
  const ranked = policy.rank(findings);
  const of = (category) => ranked.filter((finding) => policy.category(finding.state) === category);
  return { ranked, risks: of('risk'), gaps: of('gap'), strengths: of('strength'), observations: of('observation') };
}

/** Order gap records by impact, then lens priority, then evidence state. */
export function rankGaps(gaps, policy, config) {
  const position = (list, value) => (list.includes(value) ? list.indexOf(value) : list.length);
  const keys = [
    (gap) => position(config.ranking.impactOrder, gap.impact),
    (gap) => policy.lens(gap.lens)?.rank ?? 99,
    (gap) => position(config.evidenceStates.order, gap.evidenceState),
  ];
  return [...gaps].sort((a, b) => keys.reduce((difference, key) => difference || key(a) - key(b), 0));
}
