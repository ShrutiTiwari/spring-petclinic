// Functional correctness: the lens view's own content. Findings, gaps, topics and reports
// are added by the shared lens view.

import { withInfo } from '../../components/info.js';
import { metricTiles } from '../../components/metrics.js';
import { href } from '../../core/router.js';
import { disclosure, el, list, percent, provenanceTag, seconds } from '../../core/ui.js';

const topic = (id, query) => href(['lenses', 'functional-correctness', id], query);

export function renderTestingSummary(container, result, context) {
  if (!result.available) {
    container.append(el('div', { class: 'callout attention' },
      el('strong', {}, result.unreadable.length ? 'The test reports could not be read. ' : 'No test reports were found. '),
      'Functional correctness is Not Assessed. Missing evidence is never treated as a pass.',
      list(result.unreadable)));
    return;
  }
  const { summary, classification, freshness, environment, unreadable } = result;
  const categories = classification.byCategory;
  container.append(
    freshness.verdict === 'stale' ? el('div', { class: 'callout attention' }, el('strong', {}, 'These results are stale. '), 'They describe older code and are not a current judgement.', list(freshness.reasons)) : '',
    unreadable.length ? el('div', { class: 'callout attention' }, el('strong', {}, `${unreadable.length} test report(s) could not be read. `), 'Results below cover only the readable reports.', list(unreadable)) : '',
    metricTiles([
      { label: 'Passed', learn: 'metrics.tests.passed', value: `${summary.passed} / ${summary.total}`, note: `${summary.classes} classes`, href: topic('test-explorer', { filter: 'passed' }) },
      { label: 'Failed or errored', learn: 'metrics.tests.failed', value: String(summary.failures + summary.errors), note: `${summary.failures} failed, ${summary.errors} errors`, tone: summary.failures + summary.errors ? 'poor' : '', href: topic('test-explorer', { filter: summary.errors && !summary.failures ? 'error' : 'failed' }) },
      { label: 'Skipped', learn: 'metrics.tests.skipped', value: String(summary.skipped), note: 'disabled or aborted', tone: summary.skipped ? 'attention' : '', href: topic('test-explorer', { filter: 'skipped' }) },
      { label: 'Unit / integration', learn: 'metrics.tests.classification', value: `${categories.unit.tests} / ${categories.integration.tests}`, note: categories.unclassified.tests ? `${categories.unclassified.tests} unclassified` : 'all classified', href: topic('test-mix') },
      { label: 'Setup share of time', learn: 'metrics.tests.fixtureOverhead', value: summary.suiteTime > 0 ? percent((summary.fixtureOverhead / summary.suiteTime) * 100) : 'n/a', note: `of ${seconds(summary.suiteTime, 1)}`, href: topic('duration') },
    ]),
    disclosure(['About this test run: freshness ', freshness.verdict], el('div', { class: 'evidence-header small' },
      provenanceTag('build-snapshot'),
      el('span', {}, `${context.manifest?.testReports?.files.length ?? 0} Surefire XML files from `, el('code', {}, context.manifest?.testReports?.directory ?? 'n/a')),
      el('span', {}, 'Commit ', el('code', {}, environment.commitAbbrev || 'unknown'), environment.dirty.includes('true') ? ' (uncommitted changes)' : ''),
      el('span', {}, `Java ${environment.javaVersions.join(', ') || 'unknown'} (${environment.javaVendors.join(', ') || 'vendor unknown'})`),
      el('span', { class: `freshness f-${freshness.verdict}` }, withInfo(`Freshness: ${freshness.verdict}`, 'metrics.evidence.freshness')),
      el('div', { class: 'full' }, list([...new Set([...freshness.reasons, ...result.caveats])])))));
}
