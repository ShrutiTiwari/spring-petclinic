// Dependency and build health lens: CycloneDX inventory.

import { el, disclosure, table } from '../../core/ui.js';
import { parseInventory } from '../../core/sbom.js';
import { defineLens } from '../shared.js';
import { assessDependencies } from './assess.js';

export const { judges, collect, summary, renderSummary } = defineLens({
  assess: assessDependencies,
  read: async ({ client, manifest, reports }) => ({
    inventory: parseInventory(await client.artifact('sbom-json')),
    manifest,
    reportUrl: reports.get('dependencies')?.html?.available ? reports.get('dependencies').html.url : null,
  }),
  visualise: ({ licences }) => licences.length > 0 && disclosure(`Licences as recorded in the SBOM (${licences.length})`,
    table(['Licence', 'Components'], licences.map(({ name, count }) => el('tr', {}, el('td', {}, name), el('td', { class: 'num' }, String(count)))))),
});
