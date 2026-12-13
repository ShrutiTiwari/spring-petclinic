// Overview: a fixed number of fixed-size blocks, whatever the number of lenses (limits in
// config/overview.json). Every item links to the view that holds its detail.

import { findingList, gapList } from '../components/findings.js';
import { metricTiles } from '../components/metrics.js';
import { EVIDENCE } from '../core/evidence-state.js';
import { href } from '../core/router.js';
import { el } from '../core/ui.js';

/** Select what the Overview shows (pure). */
export function selectOverview(model) {
  const { limits } = model.context.config.overview;
  const assessed = model.lenses.filter((lens) => lens.assessed).length;
  const evidenceGaps = model.gaps.filter((gap) => gap.evidenceState !== EVIDENCE.AVAILABLE && gap.evidenceState !== EVIDENCE.NO_RULE);
  const { risks, strengths } = model.findings;
  // One headline per lens before a second from any, so no lens fills every slot.
  const depth = Math.max(0, ...model.lenses.map((lens) => lens.headlines.length));
  const headlines = Array.from({ length: depth }, (_, index) => model.lenses.map((lens) => lens.headlines[index])).flat().filter(Boolean);
  const implemented = model.lenses.filter((lens) => lens.implemented).length;
  return {
    metrics: [
      ...headlines.slice(0, limits.metrics - 1),
      { label: 'Lenses assessed', value: `${assessed} / ${model.lenses.length}`, note: `${implemented} implemented. Coverage, not health`, href: href('lenses') },
    ],
    risks: risks.slice(0, limits.risks),
    strengths: strengths.slice(0, limits.strengths),
    gaps: evidenceGaps.slice(0, limits.gaps),
    investigations: risks.filter((risk) => risk.investigate.length > 0).slice(0, limits.investigations).map((risk) => ({ text: risk.investigate[0], href: href(['findings', risk.id]), title: risk.title })),
    totals: { risks: risks.length, strengths: strengths.length, gaps: model.gaps.length },
  };
}

export function overviewView(model, rest) {
  if (rest.length) {
    return null;
  }
  const overview = selectOverview(model);
  const { context } = model;
  const more = (group, count, label) => el('a', { class: 'more small', href: href('findings', { group }) }, `All ${count} ${label} →`);
  const block = (title, tone, ...content) => el('section', { class: `overview-block ${tone}` }, el('h2', {}, title), ...content);
  return {
    title: 'Overview',
    content: [
      metricTiles(overview.metrics),
      el('div', { class: 'overview-grid' },
        block('Confirmed risks', 'attention', findingList(overview.risks, context, { emptyText: 'No risks are confirmed in the assessed evidence. See the gaps before concluding there are none.' }), more('risks', overview.totals.risks, 'risks')),
        block('Assessment gaps', 'unassessed', gapList(overview.gaps.map((gap) => ({ ...gap, learn: null, reason: null })), context), more('gaps', overview.totals.gaps, 'gaps')),
        block('Strengths', 'good', findingList(overview.strengths, context, { emptyText: 'No strengths are supported by current evidence.' }), more('strengths', overview.totals.strengths, 'strengths')),
        block('Investigate next', '', overview.investigations.length
          ? el('ol', { class: 'row-list' }, overview.investigations.map((item) => el('li', { class: 'row-item' }, el('div', {}, item.text), el('a', { class: 'small', href: item.href }, item.title))))
          : el('p', { class: 'muted' }, 'Nothing recommended. Start with the assessment gaps.'))),
    ],
  };
}
