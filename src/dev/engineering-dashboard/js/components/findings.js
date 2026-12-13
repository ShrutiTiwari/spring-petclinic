// Finding and gap lists, and the single full finding detail.

import { href } from '../core/router.js';
import { badge, confidenceTag, el, externalLink, list, provenanceTag } from '../core/ui.js';
import { evidenceTag } from './evidence.js';
import { infoButton } from './info.js';
import { renderReferences } from './references.js';

const TONE = { 'Good': 'good', 'Needs Attention': 'attention', 'Poor': 'poor' };

export function typeTag(finding) {
  return finding.type === 'manual' ? provenanceTag('manual') : provenanceTag(finding.provenance || 'build-snapshot');
}

/** Compact, linked rows. The detail lives only in the finding view. */
export function findingList(findings, context, { showLens = true, emptyText = 'None.' } = {}) {
  if (findings.length === 0) {
    return el('p', { class: 'muted' }, emptyText);
  }
  return el('ol', { class: 'row-list' }, findings.map((finding) => el('li', { class: `row-item s-${TONE[finding.state] || 'unassessed'}` },
    el('a', { class: 'row-title', href: href(['findings', finding.id]) }, finding.title),
    el('div', { class: 'row-meta small' },
      finding.state ? badge(finding.state) : null,
      showLens ? el('span', { class: 'muted' }, context.policy.lens(finding.lens)?.title) : null,
      finding.type === 'automated' ? el('span', {}, finding.value) : null,
      context.policy.category(finding.state) === 'risk' ? el('span', { class: 'muted' }, `${finding.impact} impact · ${finding.severity}`) : null,
      el('span', { class: 'muted' }, finding.type === 'manual' ? 'Manual review' : 'Automated')))));
}

export function gapList(gaps, context, { showLens = true, emptyText = 'None.' } = {}) {
  if (gaps.length === 0) {
    return el('p', { class: 'muted' }, emptyText);
  }
  return el('ul', { class: 'row-list' }, gaps.map((gap) => el('li', { class: 'row-item s-unassessed' },
    el('div', {}, el('a', { class: 'row-title', href: gap.href }, gap.title), gap.learn ? [' ', infoButton(gap.learn, gap.title)] : null),
    el('div', { class: 'row-meta small' },
      evidenceTag(gap.evidenceState, context),
      showLens ? el('span', { class: 'muted' }, context.policy.lens(gap.lens)?.title) : null),
    el('div', { class: 'small muted' }, gap.reason))));
}

export function findingDetail(finding, context) {
  const lens = context.policy.lens(finding.lens);
  const manual = finding.type === 'manual';
  const row = (label, ...value) => [el('dt', {}, label), el('dd', {}, value)];
  return el('div', {},
    el('div', { class: 'tag-row' }, badge(finding.state), evidenceTag(finding.evidenceState, context), confidenceTag(finding.confidence), typeTag(finding)),
    el('p', { class: 'observed' }, finding.value),
    el('dl', { class: 'finding-facts' },
      row(manual ? 'Why it matters' : 'Judgement', finding.stateReason),
      row('Lens', el('a', { href: href(['lenses', lens.id]) }, lens.title)),
      finding.metricKey ? row('Metric', finding.title, ' ', infoButton(finding.metricKey, finding.title)) : null,
      row('Evidence', list(finding.evidence)),
      row('Rule applied', el('p', {}, finding.rule.text),
        el('p', { class: 'small muted' }, [finding.rule.policyType, finding.rule.policyRef].filter(Boolean).join(' · ')),
        finding.rule.caveat ? el('p', { class: 'small caveat' }, finding.rule.caveat) : null),
      finding.impact ? row('Ranking', `${finding.impact} impact · ${finding.severity} severity · ${finding.actionability} actionability`,
        finding.ratingRationale ? el('p', { class: 'small muted' }, finding.ratingRationale) : null) : null,
      row('Confidence', `${finding.confidence.level}. `, el('span', { class: 'small muted' }, finding.confidence.definition), list(finding.confidence.reasons, 'small')),
      row('Investigate', list(finding.investigate) || 'Nothing recommended.'),
      row('Original report', finding.reportLink ? externalLink(finding.reportLink.url, `${finding.reportLink.label} ↗`)
        : manual ? 'Source code, cited below.' : 'No HTML report is available.')),
    finding.references ? renderReferences(finding) : null);
}
