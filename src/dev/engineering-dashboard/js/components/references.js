// Source references of a manual finding, with the result of re-checking each one.

import { referenceLocation } from '../core/evidence-client.js';
import { REFERENCE_STATUS } from '../core/manual.js';
import { disclosure, el, externalLink } from '../core/ui.js';

const STATUS_TEXT = {
  [REFERENCE_STATUS.VERIFIED]: 'all verified against the current source',
  [REFERENCE_STATUS.MOVED]: 'moved, review again',
  [REFERENCE_STATUS.DRIFTED]: 'changed, review again before trusting',
  [REFERENCE_STATUS.UNAVAILABLE]: 'could not be read, not verified',
};

export function renderReferences(finding) {
  return el('section', { class: 'subsection' },
    el('h2', {}, 'Source references'),
    el('p', { class: `small verification v-${finding.verification}` }, `${finding.references.length} references: ${STATUS_TEXT[finding.verification]}.`),
    el('ol', { class: 'references' }, finding.references.map((reference) => {
      const { url, path } = referenceLocation(reference);
      const { status, message, excerpt } = reference.verification;
      return el('li', { class: `ref r-${status}` },
        el('code', {}, `${path}:${reference.line}${reference.endLine ? `-${reference.endLine}` : ''}`), ' ',
        status === REFERENCE_STATUS.UNAVAILABLE ? null : externalLink(url, 'open ↗'),
        el('div', { class: 'small muted' }, [message, reference.note].filter(Boolean).join(' ')),
        excerpt ? disclosure('Show code', el('pre', { class: 'excerpt' }, excerpt.map((line) => `${String(line.number).padStart(4)}  ${line.text}`).join('\n'))) : null);
    })));
}
