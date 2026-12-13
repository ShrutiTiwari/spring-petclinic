// Functional correctness lens. Wires browser I/O to the pure extraction and assessment
// modules and publishes the lens contract described in ../registry.js.

import { href } from '../../core/router.js';
import { assessTesting, formatPercent } from './assess.js';
import { parseComposeServices } from './classify.js';
import { renderTestingSummary } from './summary.js';
import { parseSurefireXml } from './surefire-dom.js';
import { databasesTopic } from './topics/databases.js';
import { durationTopic } from './topics/duration.js';
import { explorerTopic } from './topics/explorer.js';
import { measurementsTopic } from './topics/measurements.js';
import { testMixTopic } from './topics/test-mix.js';

const LENS = 'functional-correctness';

export const topics = [testMixTopic, databasesTopic, durationTopic, explorerTopic, measurementsTopic];

export async function collect(context) {
  const reports = context.manifest?.testReports || { directory: null, files: [] };
  const unreadable = [];
  const parsed = await Promise.all(reports.files.map(async (file) => {
    const response = await context.client.text(file.url);
    if (!response.ok) {
      unreadable.push(`${file.name}: ${response.error}`);
      return null;
    }
    try {
      return parseSurefireXml(response.body, file);
    } catch (error) {
      unreadable.push(error.message);
      return null;
    }
  }));
  const suites = parsed.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));

  const sources = new Map();
  await Promise.all(suites.map(async (suite) => {
    const response = await context.client.text(`/engineering-reports/api/sources/test/${encodeURIComponent(suite.name)}`);
    sources.set(suite.name, response.ok ? response.body : null);
  }));

  return assessTesting({
    suites,
    sources,
    unreadable,
    sourceFiles: context.manifest?.sources || null,
    composeText: await context.client.artifact('docker-compose'),
    pomText: await context.client.artifact('pom'),
    runtime: context.runtime,
    testReports: reports,
    config: context.config.testing,
    policy: context.policy,
    links: { surefireHtml: context.reports.get('surefire')?.html?.available ? context.reports.get('surefire').html.url : null },
    parseCompose: parseComposeServices,
  });
}

export function summary(result) {
  const { summary: counts, databases } = result;
  const measurements = href(['lenses', LENS, measurementsTopic.id]);
  const explorer = (filter) => href(['lenses', LENS, explorerTopic.id], { filter });
  const gaps = result.missing.map((item) => ({
    id: item.key, lens: item.lens, title: item.label, learn: item.key, impact: item.impact,
    evidenceState: item.evidenceState, reason: item.evidence[0], href: measurements,
  }));
  if (['partial', 'stale'].includes(result.freshness.verdict) || result.unreadable.length > 0) {
    gaps.push({
      id: 'tests.scope', lens: LENS, title: 'Test results do not cover all current code', learn: 'metrics.evidence.freshness', impact: 'High',
      evidenceState: result.evidenceState, reason: [...result.unreadable, ...result.freshness.reasons].join(' '), href: href('metadata'),
    });
  }
  // A headline must not look healthier than its evidence.
  const warning = result.freshness.verdict === 'stale' ? 'stale run, not a current result'
    : result.unreadable.length > 0 ? `${result.unreadable.length} reports unreadable` : null;
  const tone = (problem) => problem || (warning ? 'attention' : '');
  return {
    evidenceState: result.evidenceState,
    measuredMetricCount: result.measuredMetricCount,
    findings: result.findings,
    gaps,
    headlines: result.available ? [
      { label: 'Tests passed', learn: 'metrics.tests.passRate', value: `${counts.passed} / ${counts.executed}`, note: warning || formatPercent(counts.passRate), href: explorer('passed'), tone: tone(counts.failures + counts.errors > 0 && 'poor') },
      { label: 'Skipped tests', learn: 'metrics.tests.skipped', value: String(counts.skipped), note: warning || 'in this run', href: explorer('skipped'), tone: tone(counts.skipped > 0 && 'attention') },
      { label: 'External databases verified', learn: 'metrics.tests.externalDatabase', value: `${databases.filter((d) => d.assessment.state === 'Good').length} / ${databases.length}`, note: warning || databases.map((d) => d.label).join(', '), tone: tone(), href: href(['lenses', LENS, databasesTopic.id]) },
    ] : [],
  };
}

export const renderSummary = renderTestingSummary;
