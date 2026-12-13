// Reliability lens: live health and server errors.

import { readApplicationRequests, readJson } from '../../core/live-metrics.js';
import { defineLens } from '../shared.js';
import { assessReliability, interpretHealth } from './assess.js';

export const { judges, collect, summary, renderSummary } = defineLens({
  judges: ['health'],
  assess: assessReliability,
  async read({ client }) {
    const status = async (url) => interpretHealth(await client.text(url), await readJson(client, url));
    const [health, liveness, readiness, requests] = await Promise.all([
      status('/actuator/health'), status('/actuator/health/liveness'), status('/actuator/health/readiness'), readApplicationRequests(client),
    ]);
    return { health, probes: { liveness: liveness?.status, readiness: readiness?.status }, requests };
  },
});
