// Assessment layer for the Testing and correctness lens (pure; no DOM, no fetch).
// Combines extracted measurements with policy rules. Never invents values: anything
// that cannot be derived from evidence is reported as missing.

import { EVIDENCE, readEvidenceState } from '../../core/evidence-state.js';
import { automatedFinding as finding } from '../../core/findings.js';
import { assessFreshness, assessScope } from '../../core/freshness.js';
import { classifyMethods, classifyTestClass, databaseFor, infrastructureTag, scanSource } from './classify.js';
import {
  classTimings, countMatches, mergeLogEvents, parseLogEvents, simpleName, slowestClasses, slowestTests, summariseSuites,
} from './extract.js';

const LENS = 'functional-correctness';

/**
 * @param {object} input
 * @param {object[]} input.suites          parsed Surefire suites
 * @param {Map<string,string|null>} input.sources  test class name -> source text (null if unreadable)
 * @param {string|null} input.composeText  docker-compose.yml contents
 * @param {string|null} input.pomText      pom.xml contents
 * @param {object} input.runtime           { infoAvailable, commit, commitTime, javaTarget, metricNames|null }
 * @param {object} input.testReports       manifest testReports section
 * @param {object|null} input.sourceFiles  manifest source inventory { main, test }
 * @param {string[]} [input.unreadable]   messages for reports that could not be read
 * @param {object} input.config            config/testing-lens.json
 * @param {object} input.policy            policy engine
 * @param {object} input.links             { surefireHtml, surefireXmlDirectory }
 * @param {Function} input.parseCompose    docker-compose parser
 */
export function assessTesting(input) {
  const { suites, sources, config, policy, runtime, links, unreadable = [] } = input;
  const available = suites.length > 0;
  const summary = summariseSuites(suites);

  // Source scans and classification.
  const scans = new Map();
  for (const suite of suites) {
    scans.set(suite.name, scanSource(sources.get(suite.name) ?? null, config));
  }
  const perClass = suites.map((suite) => {
    const scan = scans.get(suite.name);
    const classification = classifyTestClass(scan, config.classification);
    return { name: suite.name, simpleName: simpleName(suite.name), tests: suite.tests, sourceAvailable: scan.available, infrastructure: infrastructureTag(scan, config.classification), ...classification };
  });
  const byCategory = {};
  for (const category of config.classification.categories) {
    const members = perClass.filter((entry) => entry.category === category);
    byCategory[category] = { classes: members.length, tests: members.reduce((sum, entry) => sum + entry.tests, 0) };
  }

  const { byStyle, methodStyles } = styleBreakdown({ suites, scans, perClass, config });

  // Environment and freshness: the run's own record, compared with the code that exists now.
  const environment = environmentOf(suites);
  const reportCommit = environment.commits.length === 1 ? environment.commits[0] : null;
  const oldestReport = suites.map((suite) => suite.lastModified).filter(Boolean).sort()[0] || null;
  const freshness = environment.commits.length > 1
    ? { verdict: 'stale', reasons: [`Test reports come from ${environment.commits.length} different commits.`] }
    : assessFreshness({
        reportCommit,
        reportDirty: environment.dirty.includes('true') ? 'true' : environment.dirty[0],
        runningCommit: runtime.commit,
        commitTime: runtime.commitTime,
        lastModified: oldestReport,
        scope: assessScope(input.sourceFiles, suites),
      });
  const evidenceState = readEvidenceState({
    available, unreadable: unreadable.length, consistent: summary.countsConsistent, freshness: freshness.verdict,
  });
  const reliability = { stale: freshness.verdict === 'stale', unreliable: unreadable.length > 0 || !summary.countsConsistent };
  const judge = (ruleId, measurement) => policy.qualify(policy.evaluate(ruleId, measurement), reliability);

  // Logs and infrastructure.
  const logEvents = suites.map((suite) => ({ suite: suite.name, events: parseLogEvents(suite.output, config.logPatterns) }));
  const infrastructure = mergeLogEvents(logEvents.map((entry) => entry.events));
  const composeServices = input.parseCompose(input.composeText);
  const databases = assessDatabases({ suites, scans, logEvents, composeServices, config, judge, available, unreadable });

  // SQL statements (partial: only where SQL logging is enabled).
  const sql = suites
    .map((suite) => ({
      name: suite.name,
      simpleName: simpleName(suite.name),
      count: countMatches(suite.output, config.logPatterns.sqlStatement),
      perCase: suite.cases.map((testCase) => ({ name: testCase.name, count: countMatches(testCase.output, config.logPatterns.sqlStatement) })),
    }))
    .filter((entry) => entry.count > 0);

  // Findings.
  const caveats = [];
  if (environment.javaSpecifications.length > 0 && runtime.javaTarget
      && !environment.javaSpecifications.includes(String(runtime.javaTarget))) {
    caveats.push(`Tests ran on Java ${environment.javaSpecifications.join(', ')}, but the build targets Java ${runtime.javaTarget}. The declared baseline was not exercised.`);
  }
  if (available && !summary.countsConsistent) {
    caveats.push('Suite-level counts and per-test results disagree.');
  }
  if (unreadable.length > 0) {
    caveats.push(`${unreadable.length} test report(s) could not be read.`);
  }
  if (freshness.verdict === 'partial') {
    caveats.push(...freshness.reasons);
  }
  const directKind = available ? 'direct' : 'missing';
  const reportLink = links.surefireHtml ? { label: 'Surefire report', url: links.surefireHtml } : null;
  const findings = [];

  const execution = judge('tests.execution', {
    available, executed: summary.executed, failures: summary.failures, errors: summary.errors,
  });
  findings.push(finding({
    evidenceState, policy,
    id: 'tests.execution',
    metricKey: 'metrics.tests.passRate',
    metricName: 'Test failures and errors',
    value: available ? `${summary.passed}/${summary.executed} executed tests passed (${formatPercent(summary.passRate)})` : 'No test reports',
    assessment: execution,
    evidence: available ? [
      `${summary.total} tests in ${summary.classes} classes: ${summary.failures} failed, ${summary.errors} errors, ${summary.skipped} skipped.`,
      `Source: ${input.testReports.files.length} Surefire XML files in ${input.testReports.directory}.`,
      ...freshness.reasons,
      ...unreadable,
    ] : ['No Surefire XML reports were found in the allow-listed directories.'],
    confidence: policy.confidence(directKind, freshness.verdict, caveats),
    investigate: summary.failures + summary.errors > 0
      ? ['Open the failing classes in the Test explorer for messages and stack traces.']
      : ['Passing tests establish confidence only in what they assert. Review the manual findings on assertion strength (M3 and M5).'],
    reportLink,
  }));

  const skippedAssessment = judge('tests.skipped', { available, value: summary.skipped });
  findings.push(finding({
    evidenceState, policy,
    id: 'tests.skipped',
    metricKey: 'metrics.tests.skipped',
    metricName: 'Skipped tests',
    value: available ? `${summary.skipped} skipped` : 'No test reports',
    assessment: skippedAssessment,
    evidence: available
      ? [`Sum of the 'skipped' attributes across ${summary.classes} suites.`, `${databases.reduce((n, d) => n + d.skipConditions.length, 0)} Docker-dependent skip conditions exist in source (finding M6), so this count depends on the machine that ran the build.`]
      : ['No test reports.'],
    confidence: policy.confidence(directKind, freshness.verdict, caveats),
    investigate: summary.skipped > 0 ? ['Check each skipped test\'s reason in the Test explorer.'] : ['Check that CI also runs with Docker available, so that 0 skipped tests holds there too.'],
    reportLink,
  }));

  for (const database of databases) {
    findings.push(finding({
    evidenceState, policy,
      id: `tests.externalDatabase.${database.id}`,
      metricKey: 'metrics.tests.externalDatabase',
      metricName: `${database.label} integration tests`,
      value: database.found ? `${database.executed - database.failures - database.errors}/${database.tests} passed, ${database.skipped} skipped` : 'No matching test class',
      assessment: database.assessment,
      evidence: [
        database.found ? `Classes: ${database.classes.map(simpleName).join(', ')} (matched by @ActiveProfiles).` : 'No test class matched this database rule.',
        database.provisioning.length ? `Provisioned via ${database.provisioning.join(', ')}.` : 'Provisioning mechanism not detected.',
        database.declaredImages.length ? `Declared image: ${database.declaredImages.map((image) => image.image).join(', ')}.` : 'No declared image found.',
      ],
      confidence: policy.confidence(directKind, freshness.verdict, caveats),
      investigate: ['The tests are few and some assertions are weak (manual findings M3 and M5). Passing here proves less than the pass count suggests.'],
      reportLink,
    }));
  }

  const missing = missingMetrics({ input, summary, infrastructure, sql, scans, runtime });

  return {
    available,
    suites,
    summary,
    timings: classTimings(suites),
    slowestClasses: slowestClasses(suites, config.display.slowestCount),
    slowestTests: slowestTests(suites, config.display.slowestCount),
    classification: { byCategory, perClass, byStyle, methodStyles },
    databases,
    infrastructure,
    sql,
    environment,
    freshness,
    evidenceState,
    unreadable,
    caveats,
    findings,
    missing,
    measuredMetricCount: available ? 12 + databases.length : 0,
  };
}

/** Test counts per style, refined per method where the source shows what a method does. */
function styleBreakdown({ suites, scans, perClass, config }) {
  const styles = new Map(config.classification.styles.map((style) => [style.id, { ...style, tests: 0, dockerTests: 0, classes: new Set() }]));
  const methodStyles = new Map();
  suites.forEach((suite, index) => {
    const classResult = perClass[index];
    const methods = classifyMethods(scans.get(suite.name), classResult, suite.cases.map((testCase) => testCase.name), config.classification);
    methodStyles.set(suite.name, methods);
    for (const testCase of suite.cases) {
      const style = styles.get(methods.get(testCase.name).style);
      style.tests += 1;
      style.dockerTests += classResult.infrastructure ? 1 : 0;
      style.classes.add(suite.name);
    }
  });
  return { byStyle: [...styles.values()].map((style) => ({ ...style, classes: style.classes.size })), methodStyles };
}

function assessDatabases({ suites, scans, logEvents, composeServices, config, judge, available, unreadable }) {
  return config.externalDatabases.map((database) => {
    const members = suites.filter((suite) => {
      const match = databaseFor(scans.get(suite.name), config.externalDatabases);
      return match && match.id === database.id;
    });
    const totals = members.reduce((sum, suite) => ({
      tests: sum.tests + suite.tests,
      failures: sum.failures + suite.failures,
      errors: sum.errors + suite.errors,
      skipped: sum.skipped + suite.skipped,
    }), { tests: 0, failures: 0, errors: 0, skipped: 0 });
    const executed = totals.tests - totals.skipped;
    const provisioning = new Set();
    const declaredImages = [];
    const skipConditions = [];
    for (const suite of members) {
      const scan = scans.get(suite.name);
      scan.provisioning.forEach((p) => provisioning.add(p.label));
      scan.imageDeclarations.forEach((d) => declaredImages.push({ image: d.image, source: `${simpleName(suite.name)}.java`, line: d.line, className: suite.name }));
      scan.composeServices.forEach((c) => c.services.forEach((service) => {
        const declared = composeServices.find((s) => s.name === service);
        if (declared && declared.image && !declaredImages.some((d) => d.image === declared.image)) {
          declaredImages.push({ image: declared.image, source: 'docker-compose.yml', line: declared.imageLine, service });
        }
      }));
      scan.skipConditions.forEach((s) => skipConditions.push({ ...s, className: suite.name }));
    }
    const events = mergeLogEvents(logEvents.filter((entry) => members.some((suite) => suite.name === entry.suite)).map((entry) => entry.events));
    const isHelper = (image) => (config.helperImages?.patterns || []).some((pattern) => new RegExp(pattern).test(image));
    // A missing class proves nothing while some reports are unreadable: its report may be one of them.
    const searchable = available && (members.length > 0 || unreadable.length === 0);
    const assessment = judge('tests.externalDatabase', { available: searchable, found: members.length > 0, executed, ...totals });
    return {
      id: database.id,
      label: database.label,
      found: members.length > 0,
      classes: members.map((suite) => suite.name),
      ...totals,
      executed,
      time: members.reduce((sum, suite) => sum + suite.time, 0),
      provisioning: [...provisioning],
      declaredImages,
      observedImages: events.imagesCreated.filter((image) => !isHelper(image)),
      helperImages: events.imagesCreated.filter(isHelper),
      composeContainers: events.composeContainers,
      containerStarts: events.containerStarts.filter((start) => !isHelper(start.image)),
      springContexts: events.springContexts,
      skipConditions,
      assessment,
    };
  });
}

function missingMetrics({ input, summary, infrastructure, sql, scans, runtime }) {
  const checks = input.config.buildConfigurationChecks;
  const pom = input.pomText;
  const missing = [];
  const lacks = (pattern) => pom !== null && !new RegExp(pattern).test(pom);

  missing.push({
    key: 'metrics.tests.mutationScore', impact: 'Medium', label: 'Mutation score', lens: 'test-effectiveness', status: 'Not measurable', evidenceState: EVIDENCE.NOT_COLLECTED,
    evidence: [pom === null ? 'pom.xml could not be read.' : (lacks(checks.mutationTesting) ? 'No mutation testing plugin (for example PIT) is configured in pom.xml.' : 'A mutation testing plugin appears in pom.xml, but no report is allow-listed yet.')],
    requires: 'A mutation testing tool such as PIT (out of scope for this phase).',
  });

  missing.push({
    key: 'metrics.tests.flakyRate', impact: 'Medium', label: 'Flaky test rate', lens: LENS, status: 'Not measurable', evidenceState: EVIDENCE.NOT_COLLECTED,
    evidence: [
      pom === null ? 'pom.xml could not be read.' : (lacks(checks.rerunFailingTests) ? 'Surefire reruns (rerunFailingTestsCount) are not configured, so flaky tests cannot be detected within a run.' : 'Surefire reruns appear to be configured.'),
      `Only one run is available (the 'flakes' attribute totals ${summary.flakes}, which is meaningless without reruns).`,
    ],
    requires: 'Repeated runs or Surefire reruns, and historical storage (out of scope).',
  });

  const startupEvidence = [];
  infrastructure.containerStarts.forEach((s) => startupEvidence.push(`Testcontainers: ${s.image} started in ${s.seconds.toFixed(2)} s${/ryuk/.test(s.image) ? ' (Testcontainers helper, not a database)' : ''}.`));
  infrastructure.composeContainers.forEach((c) => startupEvidence.push(`Docker Compose: ${c.container} ${c.from} → ${c.to ?? '?'} took ${c.seconds === null ? 'unknown' : `${c.seconds.toFixed(2)} s`}.`));
  infrastructure.imagePulls.forEach((p) => startupEvidence.push(`Image pull: ${p.image} took ${p.seconds.toFixed(2)} s.`));
  missing.push({
    key: 'metrics.tests.containerStartup', impact: 'Low', label: 'Container startup duration', lens: LENS,
    evidenceState: startupEvidence.length ? EVIDENCE.INCOMPLETE : EVIDENCE.NOT_COLLECTED,
    status: startupEvidence.length ? 'Partially measurable (log-derived, single run, Low confidence)' : 'Not measurable',
    evidence: startupEvidence.length ? startupEvidence : ['No container lifecycle lines found in captured test output.'],
    requires: 'Structured timing (for example Testcontainers events or JFR) across repeated runs for a stable measurement.',
  });

  const cacheReferences = [...scans.values()].filter((scan) => scan.available && /CacheManager|getCache\(|cache\.gets/.test(scan.text)).length;
  const cacheEvidence = [`${cacheReferences} test class(es) reference a CacheManager or cache metrics.`];
  if (runtime.metricNames) {
    cacheEvidence.push(runtime.metricNames.some((name) => name.startsWith('cache.'))
      ? 'Cache metrics are exported by the running application, but no workload was defined.'
      : 'The running application exports no cache.* metrics (checked /actuator/metrics).');
  } else {
    cacheEvidence.push('Live metrics could not be read.');
  }
  missing.push({
    key: 'metrics.tests.cacheEffectiveness', impact: 'Low', label: 'Cache effectiveness', lens: 'database', status: 'Not measurable', evidenceState: EVIDENCE.NOT_COLLECTED, evidence: cacheEvidence,
    requires: 'Cache hit and miss metrics, or tests that assert on cache state or query counts.',
  });

  const sqlEvidence = sql.length
    ? sql.map((entry) => `${entry.simpleName}: ${entry.count} SQL statement log lines across ${entry.perCase.filter((c) => c.count > 0).length} tests.`)
    : ['No Hibernate SQL log lines were captured in test output.'];
  if (runtime.metricNames) {
    sqlEvidence.push(runtime.metricNames.some((name) => name.startsWith('hibernate.'))
      ? 'Hibernate statistics metrics are exported by the running application.'
      : 'Hibernate statistics are not exported by the running application (no hibernate.* metrics).');
  }
  missing.push({
    key: 'metrics.tests.sqlStatements', impact: 'Medium', label: 'SQL query counts', lens: 'database',
    evidenceState: sql.length ? EVIDENCE.INCOMPLETE : EVIDENCE.NOT_COLLECTED,
    status: sql.length ? `Partially measurable (log-derived, ${sql.length} of ${summary.classes} classes log SQL)` : 'Not measurable',
    evidence: sqlEvidence,
    requires: 'Hibernate statistics or a datasource proxy, with representative workloads.',
  });

  missing.push({
    key: 'metrics.tests.duration', impact: 'Low', label: 'Wall-clock test phase duration', lens: LENS, status: 'Not measurable', evidenceState: EVIDENCE.NOT_COLLECTED,
    evidence: ['Surefire XML records per-class times but no start timestamps, and the Maven build log is not kept.'],
    requires: 'Build logs or CI timing data.',
  });
  return missing;
}

function environmentOf(suites) {
  const distinct = (key) => [...new Set(suites.map((suite) => suite.properties[key]).filter(Boolean))];
  return {
    javaVersions: distinct('javaVersion'),
    javaVendors: distinct('javaVendor'),
    javaSpecifications: distinct('javaSpecification'),
    commits: distinct('gitCommit'),
    commitAbbrev: distinct('gitCommitAbbrev')[0] || null,
    commitTimes: distinct('gitCommitTime'),
    dirty: distinct('gitDirty'),
    branches: distinct('gitBranch'),
    reportFormatVersions: [...new Set(suites.map((suite) => suite.reportFormatVersion).filter(Boolean))],
  };
}

export function formatPercent(value) {
  return value === null || value === undefined ? 'n/a' : `${value.toFixed(1)}%`;
}
