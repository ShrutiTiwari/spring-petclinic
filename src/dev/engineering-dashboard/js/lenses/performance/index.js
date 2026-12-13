// Performance lens: live request and JVM metrics.

import { readApplicationRequests, readMetric } from '../../core/live-metrics.js';
import { defineLens } from '../shared.js';
import { assessPerformance } from './assess.js';

export const { judges, collect, summary, renderSummary } = defineLens({
  assess: assessPerformance,
  async read({ client }) {
    const [requests, heapUsed, heapMax, gcPause, blocked, live] = await Promise.all([
      readApplicationRequests(client),
      readMetric(client, 'jvm.memory.used', { area: 'heap' }),
      readMetric(client, 'jvm.memory.max', { area: 'heap' }),
      readMetric(client, 'jvm.gc.pause'),
      readMetric(client, 'jvm.threads.states', { state: 'blocked' }),
      readMetric(client, 'jvm.threads.live'),
    ]);
    return { requests, heapUsed, heapMax, gcPause, blocked, live };
  },
});
