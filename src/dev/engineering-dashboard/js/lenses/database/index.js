// Database engineering lens: live HikariCP metrics.

import { readMetric } from '../../core/live-metrics.js';
import { defineLens } from '../shared.js';
import { assessDatabase } from './assess.js';

const METERS = ['active', 'max', 'pending', 'timeout', 'acquire'];

export const { judges, collect, summary, renderSummary } = defineLens({
  assess: assessDatabase,
  read: async ({ client }) => Object.fromEntries(await Promise.all(
    METERS.map(async (name) => [name, await readMetric(client, `hikaricp.connections.${name}`)]))),
});
