// Software architecture lens: live bean wiring and request mappings.

import { readJson } from '../../core/live-metrics.js';
import { el, section, table } from '../../core/ui.js';
import { defineLens } from '../shared.js';
import { assessArchitecture } from './assess.js';

export const { judges, collect, summary, renderSummary } = defineLens({
  assess: assessArchitecture,
  async read({ client }) {
    const [beans, mappings] = await Promise.all([readJson(client, '/actuator/beans'), readJson(client, '/actuator/mappings')]);
    return { beans, mappings };
  },
  visualise: ({ controllers }) => controllers.length > 0 && section('Controllers and the repositories they use', null,
    table(['Controller', 'Routes', 'Repositories'], controllers.map((controller) => el('tr', {},
      el('td', {}, controller.name),
      el('td', { class: 'num' }, String(controller.routes)),
      el('td', {}, controller.repositories.join(', ') || 'none'))))),
});
