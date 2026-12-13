// Extraction layer for the Testing and correctness lens (pure; no DOM, no fetch).
// Input: plain suite objects produced by surefire-dom.js. Output: plain measurements.

/**
 * Aggregate counts using Surefire's own counting semantics, and cross-check them
 * against per-test results.
 */
export function summariseSuites(suites) {
  const totals = { classes: suites.length, total: 0, failures: 0, errors: 0, skipped: 0, flakes: 0, suiteTime: 0, caseTime: 0 };
  const caseStatus = { passed: 0, failed: 0, error: 0, skipped: 0 };
  for (const suite of suites) {
    totals.total += suite.tests;
    totals.failures += suite.failures;
    totals.errors += suite.errors;
    totals.skipped += suite.skipped;
    totals.flakes += suite.flakes || 0;
    totals.suiteTime += suite.time;
    for (const testCase of suite.cases) {
      totals.caseTime += testCase.time;
      caseStatus[testCase.status] = (caseStatus[testCase.status] || 0) + 1;
    }
  }
  const passed = totals.total - totals.failures - totals.errors - totals.skipped;
  const executed = totals.total - totals.skipped;
  return {
    ...totals,
    passed,
    executed,
    passRate: executed > 0 ? (passed / executed) * 100 : null,
    fixtureOverhead: totals.suiteTime - totals.caseTime,
    caseStatus,
    countsConsistent: caseStatus.passed === passed
      && caseStatus.failed === totals.failures
      && caseStatus.error === totals.errors
      && caseStatus.skipped === totals.skipped,
  };
}

export function classTimings(suites) {
  return suites.map((suite) => {
    const caseTime = suite.cases.reduce((sum, testCase) => sum + testCase.time, 0);
    return {
      name: suite.name,
      simpleName: simpleName(suite.name),
      tests: suite.tests,
      time: suite.time,
      caseTime,
      overhead: Math.max(0, suite.time - caseTime),
    };
  });
}

export function slowestClasses(suites, count) {
  return classTimings(suites).sort((a, b) => b.time - a.time).slice(0, count);
}

export function slowestTests(suites, count) {
  return suites
    .flatMap((suite) => suite.cases.map((testCase) => ({ ...testCase, simpleClassName: simpleName(testCase.className || suite.name) })))
    .sort((a, b) => b.time - a.time)
    .slice(0, count);
}

export function countMatches(text, pattern) {
  if (!text || !pattern) {
    return 0;
  }
  const regex = new RegExp(pattern, 'g');
  return (text.match(regex) || []).length;
}

/**
 * Parse infrastructure events from captured console output. Patterns come from
 * config/testing-lens.json (logPatterns).
 */
export function parseLogEvents(text, patterns) {
  const result = {
    testcontainersVersion: null,
    dockerServerVersion: null,
    dockerOperatingSystem: null,
    imagesCreated: [],
    containerStarts: [],
    imagePulls: [],
    composeFile: null,
    composeContainers: [],
    composePulled: [],
    springContexts: [],
  };
  if (!text) {
    return result;
  }
  result.testcontainersVersion = firstGroup(text, patterns.testcontainersVersion);
  result.dockerServerVersion = firstGroup(text, patterns.dockerServerVersion);
  result.dockerOperatingSystem = firstGroup(text, patterns.dockerOperatingSystem)?.trim() || null;
  const composeFile = firstGroup(text, patterns.composeFile);
  result.composeFile = composeFile ? composeFile.split(/[\\/]/).pop() : null;
  result.imagesCreated = unique(allGroups(text, patterns.containerCreated).map((groups) => groups[1]));
  result.containerStarts = allGroups(text, patterns.containerStarted).map((groups) => ({ image: groups[1], seconds: Number(groups[2]) }));
  result.imagePulls = allGroups(text, patterns.imagePull).map((groups) => ({ image: groups[1], seconds: Number(groups[2]) }));
  result.composePulled = unique(allGroups(text, patterns.composePulled).map((groups) => groups[1]));
  result.springContexts = allGroups(text, patterns.springContextStarted).map((groups) => ({ className: groups[1], seconds: Number(groups[2]) }));

  const lifecycle = new RegExp(patterns.composeLifecycle);
  const containers = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = lifecycle.exec(line.trim());
    if (!match) {
      continue;
    }
    const [, timestamp, container, event] = match;
    if (!containers.has(container)) {
      containers.set(container, {});
    }
    const events = containers.get(container);
    if (!(event in events)) {
      events[event] = Date.parse(timestamp);
    }
  }
  for (const [container, events] of containers) {
    const end = events.Healthy !== undefined ? 'Healthy' : (events.Started !== undefined ? 'Started' : null);
    const seconds = end && events.Creating !== undefined ? (events[end] - events.Creating) / 1000 : null;
    result.composeContainers.push({ container, from: 'Creating', to: end, seconds });
  }
  return result;
}

export function mergeLogEvents(eventsList) {
  const merged = parseLogEvents('', {});
  for (const events of eventsList) {
    merged.testcontainersVersion ||= events.testcontainersVersion;
    merged.dockerServerVersion ||= events.dockerServerVersion;
    merged.dockerOperatingSystem ||= events.dockerOperatingSystem;
    merged.composeFile ||= events.composeFile;
    merged.imagesCreated = unique([...merged.imagesCreated, ...events.imagesCreated]);
    merged.containerStarts.push(...events.containerStarts);
    merged.imagePulls.push(...events.imagePulls);
    merged.composeContainers.push(...events.composeContainers);
    merged.composePulled = unique([...merged.composePulled, ...events.composePulled]);
    merged.springContexts.push(...events.springContexts);
  }
  return merged;
}

export function simpleName(className) {
  return (className || '').split('.').pop();
}

function firstGroup(text, pattern) {
  if (!pattern) {
    return null;
  }
  const match = new RegExp(pattern, 'm').exec(text);
  return match ? match[1] : null;
}

function allGroups(text, pattern) {
  if (!pattern) {
    return [];
  }
  return [...text.matchAll(new RegExp(pattern, 'gm'))];
}

function unique(values) {
  return [...new Set(values)];
}
