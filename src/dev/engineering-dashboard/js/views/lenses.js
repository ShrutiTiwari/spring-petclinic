// Lens index, lens summary and investigation topics. Works for every lens: content specific
// to a lens comes from its module (see lenses/registry.js).

import { evidenceTag } from '../components/evidence.js';
import { findingList, gapList } from '../components/findings.js';
import { withInfo } from '../components/info.js';
import { reportLine } from '../components/report-links.js';
import { href } from '../core/router.js';
import { badge, disclosure, el, section, table } from '../core/ui.js';

const INDEX = { label: 'Lenses', href: href('lenses') };

export function lensesView(model, [lensId, topicId, ...rest], query) {
  if (!lensId) {
    return index(model);
  }
  const lens = model.lenses.find((candidate) => candidate.lens.id === lensId);
  if (!lens || rest.length) {
    return null;
  }
  return topicId ? topic(model, lens, topicId, query) : summary(model, lens);
}

function index(model) {
  return {
    title: 'Engineering lenses',
    content: [
      el('p', { class: 'muted small' }, 'Three separate measures. Implementation: does the dashboard read this lens? Evidence: what is available, and how many of its signals can be judged? Health: what do those judgements and manual reviews say?'),
      table(['Priority', 'Lens', 'Implementation', 'Evidence', 'Health'], model.lenses.map((entry) => el('tr', {},
        el('td', { class: 'num' }, String(entry.lens.rank)),
        el('td', {}, el('a', { href: href(['lenses', entry.lens.id]) }, entry.lens.title)),
        el('td', {}, implementation(entry)),
        el('td', {}, evidenceTag(entry.evidenceState, model.context), el('div', { class: 'small muted' }, judged(entry))),
        el('td', {}, health(entry))))),
    ],
  };
}

function implementation(entry) {
  return entry.implemented ? 'Implemented' : (entry.error ? 'Failed to load' : 'Not implemented');
}

function judged({ coverage }) {
  return `${coverage.judged} of ${coverage.total} signals judged`;
}

/** Counts, not one verdict: a single good metric does not make a whole lens good. */
function health({ risks, strengths }) {
  if (risks.length + strengths.length === 0) {
    return badge('Not Assessed');
  }
  const count = (items, word) => (items.length ? `${items.length} ${word}${items.length === 1 ? '' : 's'}` : null);
  return [count(risks, 'risk'), count(strengths, 'strength')].filter(Boolean).join(' · ');
}

function summary(model, entry) {
  const { context } = model;
  const { lens, module, result, error } = entry;
  const own = el('div', {});
  if (error) {
    own.append(el('div', { class: 'callout poor' }, `This lens could not be assessed: ${error.message}. Other views are unaffected.`));
  } else if (module) {
    module.renderSummary(own, result, context);
  } else {
    own.append(el('div', { class: 'callout unassessed' }, badge('Not Assessed'), ' ', 'This dashboard does not assess this lens from tool evidence yet. The evidence state of each signal is listed under assessment gaps.'));
  }
  const topics = result && module?.topics ? module.topics : [];
  const metrics = context.knowledge.lensMetrics(lens.catalogueSection);
  const options = { showLens: false };
  return {
    title: lens.title,
    crumbs: [INDEX],
    content: [
      el('div', { class: 'tag-row' }, evidenceTag(entry.evidenceState, context), el('span', { class: 'small muted' }, `${implementation(entry)} · ${judged(entry)} · Priority ${lens.rank} of ${model.lenses.length} · ${lens.policyRef}`)),
      own,
      entry.risks.length ? section('Risks', null, findingList(entry.risks, context, options)) : null,
      topics.length ? section('Investigate', null, el('ul', { class: 'topic-grid' }, topics.map((item) => el('li', {}, el('a', { href: href(['lenses', lens.id, item.id]) }, item.title), el('div', { class: 'small muted' }, item.description))))) : null,
      entry.strengths.length ? section('Strengths', null, findingList(entry.strengths, context, options)) : null,
      entry.gaps.length ? section('Assessment gaps', null, module
        ? disclosure(`Show ${entry.gaps.length} gaps`, gapList(entry.gaps, context, options))
        : gapList(entry.gaps, context, options)) : null,
      entry.observations.length ? disclosure(`Observations (${entry.observations.length})`, findingList(entry.observations, context, options)) : null,
      section('Original reports', null, el('ul', { class: 'plain' }, lens.reportIds.map((id) => reportLine(context.reports.get(id))))),
      metrics.length ? disclosure('Metrics in this lens', el('ul', { class: 'plain' }, metrics.map((title) => el('li', {}, withInfo(title, `catalogue.${title}`))))) : null,
    ],
  };
}

function topic(model, entry, topicId, query) {
  const definition = entry.result && entry.module?.topics?.find((candidate) => candidate.id === topicId);
  if (!definition) {
    return null;
  }
  const body = el('div', {});
  definition.render(body, entry.result, model.context, query);
  return {
    title: definition.title,
    crumbs: [INDEX, { label: entry.lens.title, href: href(['lenses', entry.lens.id]) }],
    content: [
      el('p', { class: 'muted small' }, definition.description),
      body,
      section('Original reports', null, el('ul', { class: 'plain' }, entry.lens.reportIds.map((id) => reportLine(model.context.reports.get(id))))),
    ],
  };
}
