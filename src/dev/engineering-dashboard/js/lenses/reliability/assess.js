// Reliability (pure). Only observed health has a rule (policy §5). Error rates need an
// operational requirement and representative traffic, so they are observed.

import { EVIDENCE } from '../../core/evidence-state.js';
import { automatedFinding } from '../../core/findings.js';
import { NOT_AVAILABLE, toneOf } from '../shared.js';

const LEARN = 'catalogue.Application Health';
const RULE = 'health.status';
const HEALTH_URL = '/actuator/health';

export function assessReliability({ health, probes, requests }, policy) {
  const components = Object.entries(health?.components || {});
  const caveats = [
    'Health describes this development instance at the moment of loading, not reliability over time.',
    health && components.length === 0 ? 'Component details are hidden by configuration, so it is not known which checks ran.' : null,
    requests ? 'Error figures leave out dashboard, Actuator and static-file requests.' : 'HTTP request metrics could not be read.',
  ].filter(Boolean);
  const assessment = policy.evaluate(RULE, { available: Boolean(health), status: health?.status });
  const evidenceState = health?.status ? EVIDENCE.ASSESSED : EVIDENCE.NOT_COLLECTED;
  const finding = automatedFinding({
    policy, evidenceState, assessment,
    provenance: 'live-runtime',
    id: RULE, metricKey: LEARN, metricName: 'Observed application health',
    value: health?.status ? `Status ${health.status}` : 'No measurement',
    evidence: health?.status
      ? [`Live response from ${HEALTH_URL}.`, ...components.map(([name, component]) => `${name}: ${component.status}`)]
      : [`${HEALTH_URL} could not be read.`],
    confidence: policy.confidence(health?.status ? 'direct' : 'missing', 'current', caveats.slice(0, -1)),
    investigate: ['Check which components the health endpoint covers before relying on it for alerts.'],
    reportLink: { label: 'Live health endpoint', url: HEALTH_URL },
  });
  const noTraffic = requests && requests.count === 0;
  return {
    provenance: 'live-runtime',
    evidenceState, caveats, findings: [finding],
    metrics: [
      { label: 'Health now', learn: LEARN, href: `#/findings/${RULE}`, tone: toneOf(finding.state), value: health?.status || NOT_AVAILABLE, note: finding.state },
      { label: 'Liveness / readiness', learn: LEARN, href: HEALTH_URL, observation: true, value: probes.liveness || probes.readiness ? `${probes.liveness || NOT_AVAILABLE} / ${probes.readiness || NOT_AVAILABLE}` : NOT_AVAILABLE, note: 'availability probes' },
      { label: 'Server error rate', learn: 'catalogue.HTTP Error Rate', href: '/actuator/metrics/http.server.requests', observation: true, value: requests?.errorRate != null ? `${requests.errorRate.toFixed(1)}%` : NOT_AVAILABLE, note: noTraffic ? 'No application requests yet' : (requests ? `${requests.serverErrors} of ${requests.count} requests` : null) },
    ],
    headlines: health?.status ? [{ label: 'Health now', learn: LEARN, href: '#/lenses/reliability', tone: toneOf(finding.state), value: health.status, note: 'this instance only' }] : [],
  };
}

/** Actuator answers 503 when health is DOWN, so a failed request can still be an answer. */
export function interpretHealth(response, body) {
  if (response.ok) {
    return body?.status ? body : null;
  }
  return response.status === 503 ? { status: 'DOWN' } : null;
}
