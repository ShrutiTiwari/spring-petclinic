// Performance (pure). No objective or representative workload is defined, and the policy
// forbids inventing thresholds, so every reading is an observation.

import { NOT_AVAILABLE } from '../shared.js';

const LATENCY = 'catalogue.Request Latency';
const REQUESTS_URL = '/actuator/metrics/http.server.requests';

export function assessPerformance({ requests, heapUsed, heapMax, gcPause, blocked, live }) {
  const traffic = requests?.count > 0;
  const none = requests ? 'No application requests yet' : 'HTTP metrics are unavailable';
  return {
    provenance: 'live-runtime',
    caveats: [
      'One snapshot of an idle development instance. It says nothing about production performance.',
      requests ? `Based on ${requests.count} application requests. Dashboard, Actuator and static-file requests are left out.` : null,
      'P95 and P99 latency are not exposed. The slowest request covers only a recent time window.',
    ].filter(Boolean),
    metrics: [
      { label: 'Mean latency', learn: LATENCY, href: REQUESTS_URL, observation: true, value: traffic ? milliseconds(requests.mean) : NOT_AVAILABLE, note: traffic ? `${requests.count} requests` : none },
      { label: 'Slowest recent request', learn: LATENCY, href: REQUESTS_URL, observation: true, value: traffic ? milliseconds(requests.max) : NOT_AVAILABLE, note: traffic ? 'P95 and P99 not exposed' : none },
      { label: 'Heap in use', learn: 'catalogue.JVM Memory', href: '/actuator/metrics/jvm.memory.used?tag=area:heap', observation: true, value: heapUsed ? mebibytes(heapUsed.VALUE) : NOT_AVAILABLE, note: heapMax?.VALUE > 0 ? `of ${mebibytes(heapMax.VALUE)} maximum` : null },
      { label: 'GC pause time', learn: 'catalogue.Garbage Collection', href: '/actuator/metrics/jvm.gc.pause', observation: true, value: gcPause ? milliseconds(gcPause.TOTAL_TIME) : NOT_AVAILABLE, note: gcPause ? `${gcPause.COUNT} since start` : 'No pause recorded' },
      { label: 'Blocked threads', learn: 'catalogue.CPU and Threads', href: '/actuator/metrics/jvm.threads.states?tag=state:blocked', observation: true, value: blocked ? String(blocked.VALUE) : NOT_AVAILABLE, note: live ? `of ${live.VALUE} live` : null },
    ],
  };
}

export function milliseconds(seconds) {
  const value = seconds * 1000;
  return `${value < 10 ? value.toFixed(1) : value.toFixed(0)} ms`;
}

export function mebibytes(bytes) {
  return `${Math.round(bytes / 1024 / 1024)} MiB`;
}
