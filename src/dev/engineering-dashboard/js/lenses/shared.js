// Support for lenses that fit one summary view. A lens supplies read() for browser I/O and a
// pure assess(); this module turns them into the contract described in registry.js.
//
// assess(evidence, policy) -> {
//   provenance: 'build-snapshot' | 'live-runtime',
//   metrics:   [{ label, value, note?, learn, href, tone?, observation? }]
//   findings?, headlines?, caveats?, notice?
//   evidenceState?   only when a rule was applied; otherwise derived from the lens's signals
// }

import { metricTiles } from '../components/metrics.js';
import { disclosure, el, list, provenanceTag } from '../core/ui.js';

export const NOT_AVAILABLE = 'n/a';
const UNMEASURED = [NOT_AVAILABLE, 'Not Assessed'];

/** @param {string[]} judges ids of the evidence signals this lens turns into findings */
export function defineLens({ judges = [], read, assess, visualise }) {
  return {
    judges,
    collect: async (context) => assess(await read(context), context.policy),
    summary: (result) => ({
      ...(result.evidenceState ? { evidenceState: result.evidenceState } : {}),
      measuredMetricCount: result.metrics.filter((metric) => !UNMEASURED.includes(metric.value)).length,
      findings: result.findings || [],
      gaps: [],
      headlines: result.headlines || [],
    }),
    renderSummary(container, result, context) {
      container.append(
        result.notice ? el('div', { class: 'callout unassessed' }, result.notice) : '',
        metricTiles(result.metrics),
        visualise?.(result, context) || '',
        result.caveats?.length ? disclosure('About this evidence', el('div', { class: 'small' }, provenanceTag(result.provenance), list(result.caveats))) : '');
    },
  };
}

/** Tile colour for a judged metric. Only problems are coloured. */
export function toneOf(state) {
  return { 'Poor': 'poor', 'Needs Attention': 'attention' }[state] || '';
}

export function artifactOf(manifest, id) {
  return (manifest?.artifacts || []).find((artifact) => artifact.id === id && artifact.available) || null;
}
