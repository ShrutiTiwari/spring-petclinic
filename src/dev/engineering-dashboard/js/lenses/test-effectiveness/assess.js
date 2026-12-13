// Test effectiveness (pure): branch and line coverage against policy §5.

import { automatedFinding } from '../../core/findings.js';
import { coverage } from '../../core/jacoco.js';
import { NOT_AVAILABLE, toneOf } from '../shared.js';

const LENS_METRICS = [
  { id: 'coverage.branch', type: 'BRANCH', label: 'Branch coverage', unit: 'branches', learn: 'catalogue.Branch Coverage', investigate: 'Open the package with the most missed branches and look for untested conditions and input validation.' },
  { id: 'coverage.line', type: 'LINE', label: 'Line coverage', unit: 'lines', learn: 'catalogue.Line Coverage', investigate: 'Check whether the unexecuted code carries business behaviour before adding tests for it.' },
];

export function assessTestEffectiveness(evidence, policy) {
  const { available, report, reportUrl, dataUrl, freshness, caveats, evidenceState, reliability } = evidence;
  const source = reportUrl || dataUrl || '#/reports';
  const packages = available ? report.packages.map((entry) => ({
    name: entry.name, lines: entry.counters.LINE, branches: entry.counters.BRANCH, lineCoverage: coverage(entry.counters.LINE),
  })).filter((entry) => entry.lines) : [];

  const findings = LENS_METRICS.map((metric) => {
    const counter = report?.counters[metric.type];
    const value = coverage(counter);
    const assessment = policy.qualify(policy.evaluate(metric.id, { available: available && value !== null, value: value ?? undefined }), reliability);
    const key = metric.type === 'BRANCH' ? 'branches' : 'lines';
    const worst = [...packages].filter((entry) => entry[key]?.missed > 0).sort((a, b) => b[key].missed - a[key].missed)[0];
    return automatedFinding({
      policy, evidenceState, assessment,
      id: metric.id, metricKey: metric.learn, metricName: metric.label,
      value: value === null ? 'No measurement' : `${value.toFixed(1)}% (${counter.covered} of ${counter.total} ${metric.unit})`,
      evidence: value === null ? caveats : [
        `JaCoCo report total: ${counter.covered} covered, ${counter.missed} missed.`,
        worst ? `Most missed ${metric.unit}: ${worst.name} (${worst[key].missed} of ${counter.missed}).` : `No ${metric.unit} were missed.`,
      ],
      confidence: policy.confidence(available ? 'direct' : 'missing', freshness, [...caveats, 'Coverage shows that code ran, not that its result was checked.']),
      investigate: [metric.investigate],
      reportLink: reportUrl ? { label: 'JaCoCo report', url: reportUrl } : null,
    });
  });

  const [branch, line] = findings;
  const methods = report?.counters.METHOD;
  const weakest = [...packages].sort((a, b) => a.lineCoverage - b.lineCoverage)[0];
  const tile = (finding, metric) => {
    const counter = report?.counters[metric.type];
    const value = coverage(counter);
    return {
      label: metric.label, learn: metric.learn, href: `#/findings/${finding.id}`, tone: toneOf(finding.state),
      value: value === null ? NOT_AVAILABLE : `${value.toFixed(1)}%`,
      note: value === null ? 'Not Assessed' : `${finding.state} · ${counter.covered} of ${counter.total}`,
    };
  };
  return {
    provenance: 'build-snapshot',
    evidenceState, findings, caveats, packages,
    notice: available ? null : 'Coverage is Not Assessed: no readable JaCoCo report was found.',
    metrics: [
      tile(branch, LENS_METRICS[0]),
      tile(line, LENS_METRICS[1]),
      { label: 'Lowest package', learn: 'catalogue.Line Coverage', href: source, observation: true, value: weakest ? `${weakest.lineCoverage.toFixed(1)}%` : NOT_AVAILABLE, note: weakest ? `lines, ${shortPackage(weakest.name)}` : null },
      { label: 'Methods never run', learn: 'catalogue.Line Coverage', href: source, observation: true, value: methods ? String(methods.missed) : NOT_AVAILABLE, note: methods ? `of ${methods.total}` : null },
    ],
    headlines: available ? [{ ...tile(branch, LENS_METRICS[0]) }] : [],
  };
}

export function shortPackage(name) {
  return name.split('.').pop();
}
