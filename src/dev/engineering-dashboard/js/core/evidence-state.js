// Evidence states (pure; policy §3). They describe evidence and dashboard progress.
// Health is expressed only by a finding's assessment state, never by these values.

export const EVIDENCE = Object.freeze({
  ASSESSED: 'assessed',
  AVAILABLE: 'available-not-assessed',
  NOT_COLLECTED: 'not-collected',
  STALE: 'stale',
  INCOMPLETE: 'incomplete',
  NO_RULE: 'no-rule',
});

// What best describes a lens without an assessment module, given its signals.
const LENS_ORDER = [EVIDENCE.AVAILABLE, EVIDENCE.STALE, EVIDENCE.INCOMPLETE, EVIDENCE.NO_RULE, EVIDENCE.NOT_COLLECTED];

/** State of evidence that an implemented lens has read. */
export function readEvidenceState({ available, unreadable = 0, consistent = true, freshness }) {
  if (!available) {
    return unreadable > 0 ? EVIDENCE.INCOMPLETE : EVIDENCE.NOT_COLLECTED;
  }
  if (freshness === 'stale') {
    return EVIDENCE.STALE;
  }
  return unreadable > 0 || !consistent || freshness === 'partial' ? EVIDENCE.INCOMPLETE : EVIDENCE.ASSESSED;
}

/** Resolve the evidence signals configured for a lens against what actually exists. */
export function resolveSignals(lens, manifest, runtime) {
  return (lens.evidence || []).map((signal) => ({ ...signal, lens: lens.id, ...signalState(signal, manifest, runtime) }));
}

function signalState(signal, manifest, runtime) {
  const source = signal.source;
  if (!source) {
    return { evidenceState: EVIDENCE.NOT_COLLECTED, reason: signal.why };
  }
  const artifact = source.artifact ? (manifest?.artifacts || []).find((candidate) => candidate.id === source.artifact) : null;
  const present = source.artifact ? Boolean(artifact?.available)
    : source.endpoint ? Boolean(runtime?.endpoints?.has(source.endpoint))
    : Boolean(runtime?.metricNames?.includes(source.metric));
  if (!present) {
    return { evidenceState: EVIDENCE.NOT_COLLECTED, reason: `Not found: ${source.artifact ? (artifact?.candidates || [source.artifact]).join(', ') : `live ${source.endpoint ? `endpoint '${source.endpoint}'` : `metric '${source.metric}'`}`}.` };
  }
  if (signal.rule === 'none') {
    return { evidenceState: EVIDENCE.NO_RULE, reason: signal.why };
  }
  if (artifact && Date.parse(artifact.lastModified) < Date.parse(runtime?.commitTime)) {
    return { evidenceState: EVIDENCE.STALE, reason: 'The file is older than the commit of the running build.' };
  }
  return { evidenceState: EVIDENCE.AVAILABLE, reason: signal.why };
}

export function lensEvidenceState(signals) {
  const present = new Set(signals.map((signal) => signal.evidenceState));
  return LENS_ORDER.find((state) => present.has(state)) || EVIDENCE.NOT_COLLECTED;
}
