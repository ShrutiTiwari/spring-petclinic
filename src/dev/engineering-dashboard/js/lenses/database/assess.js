// Database engineering (pure). Pool readings without a representative workload cannot be
// judged (policy §5), so every reading is an observation.

import { NOT_AVAILABLE } from '../shared.js';
import { milliseconds } from '../performance/assess.js';

const LEARN = 'catalogue.Connection Pool Saturation';
const url = (name) => `/actuator/metrics/hikaricp.connections.${name}`;

export function assessDatabase({ active, max, pending, timeout, acquire }) {
  const available = [active, max, pending, timeout, acquire].some(Boolean);
  const reading = (metric, key) => (metric?.[key] === undefined ? NOT_AVAILABLE : String(metric[key]));
  return {
    provenance: 'live-runtime',
    notice: available ? null : 'No connection pool metrics were found.',
    caveats: [
      'One snapshot of an idle development instance, so an unsaturated pool is expected and proves nothing.',
      'Results of the MySQL and PostgreSQL integration tests are under Functional correctness.',
    ],
    metrics: [
      { label: 'Active connections', learn: LEARN, href: url('active'), observation: true, value: active && max ? `${active.VALUE} / ${max.VALUE}` : NOT_AVAILABLE, note: 'in use / maximum' },
      { label: 'Waiting for a connection', learn: LEARN, href: url('pending'), observation: true, value: reading(pending, 'VALUE'), note: 'threads, now' },
      { label: 'Connection timeouts', learn: LEARN, href: url('timeout'), observation: true, value: reading(timeout, 'COUNT'), note: 'since start' },
      { label: 'Mean time to acquire', learn: LEARN, href: url('acquire'), observation: true, value: acquire?.COUNT > 0 ? milliseconds(acquire.TOTAL_TIME / acquire.COUNT) : NOT_AVAILABLE, note: acquire ? `${acquire.COUNT} acquisitions` : null },
    ],
  };
}
