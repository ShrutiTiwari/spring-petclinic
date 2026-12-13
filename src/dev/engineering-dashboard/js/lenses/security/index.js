// Security lens: exposed endpoints and SBOM inventory.

import { parseInventory } from '../../core/sbom.js';
import { defineLens } from '../shared.js';
import { assessSecurity } from './assess.js';

export const { judges, collect, summary, renderSummary } = defineLens({
  assess: assessSecurity,
  read: async ({ client, manifest, runtime }) => ({
    endpoints: runtime.endpoints,
    inventory: parseInventory(await client.artifact('sbom-json')),
    manifest,
  }),
});
