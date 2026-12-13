// Extraction helper (pure): decide whether build evidence describes the current code.
// A matching commit is not enough: uncommitted changes are invisible to it, so source
// modification times are compared with the time of the run as well (policy §6).

export const FRESHNESS = Object.freeze({ CURRENT: 'current', PARTIAL: 'partial', STALE: 'stale', UNKNOWN: 'unknown' });

// Surefire's default includes. Anything else in src/test is support code, not a missed test.
const TEST_CLASS = /(^|\.)(Test[^.]*|[^.]*Tests?|[^.]*TestCase)$/;

/**
 * Compare a test run with the source files that exist now.
 * @param {{main: object[], test: object[]}|null|undefined} sources  manifest source inventory
 * @param {{name: string, lastModified: string}[]} reports           one entry per executed test class
 * @returns scope details, or null when the inventory or the report times are unavailable
 */
export function assessScope(sources, reports) {
  const written = new Map(reports.map((report) => [report.name, toTime(report.lastModified)]));
  const times = [...written.values()].filter((time) => time !== null);
  if (!sources?.main || !sources?.test || times.length === 0) {
    return null;
  }
  const runStart = Math.min(...times);
  const testClasses = sources.test.filter((source) => TEST_CLASS.test(source.className));
  return {
    testClasses: testClasses.length,
    changedTests: testClasses.filter((s) => written.has(s.className) && toTime(s.lastModified) > written.get(s.className)).map((s) => s.className),
    uncoveredTests: testClasses.filter((s) => !written.has(s.className)).map((s) => s.className),
    changedMain: changedSince(sources.main, runStart),
  };
}

/** Class names modified after the given time (ISO string or epoch milliseconds). */
export function changedSince(sourceFiles, time) {
  const limit = typeof time === 'number' ? time : toTime(time);
  return limit === null ? [] : (sourceFiles || []).filter((s) => toTime(s.lastModified) > limit).map((s) => s.className);
}

/**
 * @param {object} input
 * @param {string} [input.reportCommit]  commit id recorded in the report (e.g. Surefire git.commit.id)
 * @param {string} [input.reportDirty]   'true' | 'false' as recorded in the report
 * @param {string} [input.runningCommit] commit id of the running application (Actuator info)
 * @param {string} [input.commitTime]    ISO time of the running application's commit
 * @param {string} [input.lastModified]  ISO or HTTP date of the report file
 * @param {object} [input.scope]         result of assessScope
 */
export function assessFreshness(input) {
  const report = normaliseCommit(input.reportCommit);
  const running = normaliseCommit(input.runningCommit);
  const modified = toTime(input.lastModified);
  const committed = toTime(input.commitTime);
  const scope = input.scope || null;

  if (report && running && !sameCommit(report, running)) {
    return verdict(FRESHNESS.STALE, `The report was produced from commit ${report.slice(0, 7)}, but the running build is ${running.slice(0, 7)}.`);
  }
  if (modified !== null && committed !== null && modified < committed) {
    return verdict(FRESHNESS.STALE, 'The report file is older than the commit of the running build.');
  }
  if (scope?.changedTests.length > 0) {
    return verdict(FRESHNESS.STALE, `${count(scope.changedTests, 'executed test class', 'executed test classes')} changed after the run: ${names(scope.changedTests)}.`);
  }

  const scopeReasons = [];
  if (scope?.uncoveredTests.length > 0) {
    scopeReasons.push(`${scope.uncoveredTests.length} of ${scope.testClasses} test classes in the source tree have no report: ${names(scope.uncoveredTests)}.`);
  }
  if (scope?.changedMain.length > 0) {
    scopeReasons.push(`${count(scope.changedMain, 'main source file was', 'main source files were')} added or changed after the run: ${names(scope.changedMain)}.`);
  }
  const unknown = [];
  if (input.reportDirty === 'true') {
    unknown.push('The working tree had uncommitted changes when the report was produced.');
  }
  if (!report) {
    unknown.push('The report does not record a commit id.');
  }
  if (!running) {
    unknown.push('The running build commit is unknown (Actuator info unavailable).');
  }
  if (!scope) {
    unknown.push('The current source files could not be compared with the run, so uncommitted changes cannot be ruled out.');
  }
  if (unknown.length > 0) {
    return verdict(FRESHNESS.UNKNOWN, ...unknown, ...scopeReasons);
  }
  if (scopeReasons.length > 0) {
    return verdict(FRESHNESS.PARTIAL, ...scopeReasons);
  }
  return verdict(FRESHNESS.CURRENT, `The report and the running build share commit ${running.slice(0, 7)}, and no source file changed after the run.`);
}

function verdict(value, ...reasons) {
  return { verdict: value, reasons };
}

function count(items, singular, plural) {
  return `${items.length} ${items.length === 1 ? singular : plural}`;
}

function names(classNames, limit = 4) {
  const simple = classNames.map((name) => name.split('.').pop());
  return simple.length > limit ? `${simple.slice(0, limit).join(', ')} and ${simple.length - limit} more` : simple.join(', ');
}

function normaliseCommit(value) {
  return typeof value === 'string' && /^[0-9a-f]{7,40}$/i.test(value.trim()) ? value.trim().toLowerCase() : null;
}

function sameCommit(a, b) {
  return a.startsWith(b) || b.startsWith(a);
}

function toTime(value) {
  if (!value) {
    return null;
  }
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}
