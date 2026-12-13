// Topic: signals that have no complete evidence, and what it would take to measure them.

import { evidenceTag } from '../../../components/evidence.js';
import { withInfo } from '../../../components/info.js';
import { el, list, table } from '../../../core/ui.js';

export const measurementsTopic = {
  id: 'missing-measurements',
  title: 'Missing measurements',
  description: 'Test signals without complete evidence, what was checked, and what would be needed.',
  render(container, result, context) {
    container.append(table(['Metric', 'Evidence', 'What was checked', 'What would be needed'], result.missing.map((item) => el('tr', {},
      el('td', {}, withInfo(item.label, item.key)),
      el('td', {}, evidenceTag(item.evidenceState, context), item.evidenceState === 'incomplete' ? el('div', { class: 'small muted' }, item.status) : null),
      el('td', { class: 'small' }, list(item.evidence)),
      el('td', { class: 'small' }, item.requires)))));
  },
};
