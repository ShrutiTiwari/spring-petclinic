// Maintainability (pure): cyclomatic complexity per method against policy §5. Checkstyle is
// judged once, under Coding standards.

import { automatedFinding } from '../../core/findings.js';
import { coverage, methodLabel } from '../../core/jacoco.js';
import { NOT_AVAILABLE, toneOf } from '../shared.js';

const LEARN = 'catalogue.Cyclomatic Complexity';
const RULE = 'complexity.method';
const SHOWN = 8;

export function assessMaintainability(evidence, policy) {
  const { available, report, reportUrl, dataUrl, freshness, caveats, evidenceState, reliability } = evidence;
  const source = reportUrl || dataUrl || '#/reports';
  const limit = policy.rule(RULE).parameters.bands[0].max;
  const methods = (available ? report.methods : [])
    .filter((method) => method.counters.COMPLEXITY)
    .map((method) => ({ label: methodLabel(method), className: method.className, line: method.line, complexity: method.counters.COMPLEXITY.total, lineCoverage: coverage(method.counters.LINE) }))
    .sort((a, b) => b.complexity - a.complexity || a.label.localeCompare(b.label));
  const highest = methods[0];
  const above = methods.filter((method) => method.complexity > limit);
  const total = report?.counters.COMPLEXITY;
  const concentration = mostComplexClass(methods);

  // The rule applies per method, so the most complex method decides the result.
  const assessment = policy.qualify(policy.evaluate(RULE, { available: Boolean(highest), value: highest?.complexity }), reliability);
  const finding = automatedFinding({
    policy, evidenceState, assessment,
    id: RULE, metricKey: LEARN, metricName: 'Highest method complexity',
    value: highest ? `${highest.complexity} in ${highest.label}` : 'No measurement',
    evidence: highest ? [
      `${above.length} of ${methods.length} methods exceed ${limit}.`,
      `Most complex: ${methods.slice(0, 3).map((method) => `${method.label} (${method.complexity}, ${covered(method)})`).join('; ')}.`,
    ] : caveats,
    confidence: policy.confidence(highest ? 'direct' : 'missing', freshness, [...caveats, 'Duplication and static analysis have not been measured, so this covers complexity only.']),
    investigate: above.length ? ['Start with complex methods that have low coverage. Do not refactor only because a threshold is exceeded.'] : ['Nothing exceeds the threshold. Review a complex method only when you next change it.'],
    reportLink: reportUrl ? { label: 'JaCoCo report', url: reportUrl } : null,
  });

  return {
    provenance: 'build-snapshot',
    evidenceState, caveats, findings: [finding],
    top: methods.slice(0, SHOWN),
    notice: available ? null : 'Complexity is Not Assessed: no readable JaCoCo report was found.',
    metrics: [
      { label: 'Highest complexity', learn: LEARN, href: `#/findings/${RULE}`, tone: toneOf(finding.state), value: highest ? String(highest.complexity) : NOT_AVAILABLE, note: highest ? `${finding.state} · ${highest.label}` : 'Not Assessed' },
      { label: `Methods above ${limit}`, learn: LEARN, href: `#/findings/${RULE}`, value: highest ? String(above.length) : NOT_AVAILABLE, note: highest ? `of ${methods.length}` : null },
      { label: 'Untested complexity', learn: LEARN, href: source, observation: true, value: total ? `${((total.missed / total.total) * 100).toFixed(1)}%` : NOT_AVAILABLE, note: total ? `${total.missed} of ${total.total} paths` : null },
      { label: 'Most complex class', learn: LEARN, href: source, observation: true, value: concentration ? String(concentration.complexity) : NOT_AVAILABLE, note: concentration ? `${concentration.name}, all methods` : null },
    ],
    headlines: highest ? [{ label: 'Highest complexity', learn: LEARN, href: '#/lenses/maintainability', tone: toneOf(finding.state), value: String(highest.complexity), note: `${finding.state} · per method` }] : [],
  };
}

export function covered({ lineCoverage }) {
  return lineCoverage === null ? 'no lines measured' : `${lineCoverage.toFixed(0)}% of lines covered`;
}

function mostComplexClass(methods) {
  const totals = new Map();
  methods.forEach((method) => totals.set(method.className, (totals.get(method.className) || 0) + method.complexity));
  const [entry] = [...totals].sort((a, b) => b[1] - a[1]);
  return entry ? { name: entry[0].split('.').pop(), complexity: entry[1] } : null;
}
