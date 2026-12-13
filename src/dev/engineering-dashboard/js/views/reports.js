// Report Library.

import { reportCard } from '../components/report-links.js';
import { el, provenanceTag } from '../core/ui.js';

export function reportsView({ context }, rest) {
  if (rest.length) {
    return null;
  }
  return {
    title: 'Report Library',
    content: [
      el('p', { class: 'legend small' },
        el('span', { class: 'status-dot s-available' }), 'available, opens in a new tab',
        el('span', { class: 'status-dot s-no-html' }), 'no HTML report',
        el('span', { class: 'status-dot s-unavailable' }), 'unavailable'),
      context.config.reports.groups.map((group) => el('section', { class: 'subsection' },
        el('h2', {}, group.title, ' ', provenanceTag(group.id === 'runtime' ? 'live-runtime' : 'build-snapshot')),
        el('p', { class: 'small muted' }, group.subtitle),
        el('ul', { class: 'report-grid' }, group.items.map((item) => reportCard(context.reports.get(item.id), context))))),
    ],
  };
}
