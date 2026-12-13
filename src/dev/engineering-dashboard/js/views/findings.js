// Findings: one group at a time, and the full detail of a single finding.

import { findingDetail, findingList, gapList } from '../components/findings.js';
import { href } from '../core/router.js';
import { disclosure, el } from '../core/ui.js';

const GROUPS = [
  ['risks', 'Confirmed risks', 'Poor or Needs Attention, supported by current evidence. Automated and manual findings are ranked together.'],
  ['gaps', 'Assessment gaps', 'What cannot be judged yet, and why. A gap is not a pass, and it is not a defect.'],
  ['strengths', 'Strengths', 'Good results, each limited to what its evidence covers.'],
  ['observations', 'Observations', 'Facts recorded for understanding. No assessment rule applies.'],
];

export function findingsView(model, [id, ...rest], query) {
  if (rest.length) {
    return null;
  }
  return id ? detail(model, id) : index(model, GROUPS.find(([group]) => group === query.group) || GROUPS[0]);
}

function detail(model, id) {
  const finding = model.findings.ranked.find((candidate) => candidate.id === id);
  return finding && {
    title: finding.title,
    crumbs: [{ label: 'Findings', href: href('findings') }],
    content: [findingDetail(finding, model.context)],
  };
}

function index(model, [group, title, description]) {
  const { context, findings, gaps } = model;
  const items = group === 'gaps' ? gaps : findings[group];
  const count = (name) => (name === 'gaps' ? gaps : findings[name]).length;
  return {
    title: 'Findings',
    content: [
      el('nav', { class: 'filters', 'aria-label': 'Finding groups' }, GROUPS.map(([name, label]) => el('a', { class: `filter ${name === group ? 'active' : ''}`, 'aria-current': name === group ? 'true' : null, href: href('findings', { group: name }) }, `${label} (${count(name)})`))),
      el('h2', {}, title),
      el('p', { class: 'small muted' }, description),
      group === 'gaps' ? gapGroups(items, context) : limited(items, model),
      group === 'risks' ? disclosure('How findings are ranked', el('p', { class: 'small' }, context.config.policy.ranking.description)) : null,
    ],
  };
}

function limited(items, model) {
  const visible = model.context.policy.paretoCount(model.measuredMetricCount);
  return [
    findingList(items.slice(0, visible), model.context),
    items.length > visible ? disclosure(`Show ${items.length - visible} more`, findingList(items.slice(visible), model.context)) : null,
  ];
}

function gapGroups(gaps, context) {
  const { order, states } = context.config.policy.evidenceStates;
  return order.map((state) => [state, gaps.filter((gap) => gap.evidenceState === state)])
    .filter(([, members]) => members.length)
    .map(([state, members], index) => el('details', { class: 'group', open: index === 0 },
      el('summary', {}, `${states[state].label} (${members.length})`),
      el('p', { class: 'small muted' }, states[state].meaning),
      gapList(members, context)));
}
