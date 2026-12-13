// Browser-only adapter: Surefire XML text -> plain suite object consumed by extract.js.
// Kept tiny so all logic stays in pure, testable modules.

// Only these JVM/git properties are kept. Others, such as class paths, contain local
// absolute paths and are deliberately dropped.
const KEPT_PROPERTIES = {
  'java.version': 'javaVersion',
  'java.vendor': 'javaVendor',
  'java.specification.version': 'javaSpecification',
  'git.commit.id': 'gitCommit',
  'git.commit.id.abbrev': 'gitCommitAbbrev',
  'git.dirty': 'gitDirty',
  'git.commit.time': 'gitCommitTime',
  'git.branch': 'gitBranch',
};

export function parseSurefireXml(text, file) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error(`${file.name} is not valid XML`);
  }
  const root = doc.documentElement;
  if (root.nodeName !== 'testsuite') {
    throw new Error(`${file.name} is not a Surefire test suite`);
  }
  // An unreadable count must not silently become zero failures.
  for (const name of ['tests', 'failures', 'errors', 'skipped']) {
    if (!/^\d+$/.test(root.getAttribute(name) ?? '')) {
      throw new Error(`${file.name} has no valid '${name}' count`);
    }
  }
  const properties = {};
  for (const property of root.getElementsByTagName('property')) {
    const key = KEPT_PROPERTIES[property.getAttribute('name')];
    if (key) {
      properties[key] = property.getAttribute('value');
    }
  }
  const outputs = [];
  const suiteOut = directChildText(root, 'system-out');
  if (suiteOut) {
    outputs.push(suiteOut);
  }
  const cases = [...root.getElementsByTagName('testcase')].map((element) => {
    const failure = firstChild(element, 'failure');
    const error = firstChild(element, 'error');
    const skipped = firstChild(element, 'skipped');
    const problem = failure || error || skipped;
    const output = directChildText(element, 'system-out');
    if (output) {
      outputs.push(output);
    }
    return {
      name: element.getAttribute('name'),
      className: element.getAttribute('classname'),
      time: toNumber(element.getAttribute('time')),
      status: failure ? 'failed' : error ? 'error' : skipped ? 'skipped' : 'passed',
      message: problem ? problem.getAttribute('message') : null,
      type: problem ? problem.getAttribute('type') : null,
      detail: problem ? (problem.textContent || '').slice(0, 4000) : null,
      flaky: Boolean(firstChild(element, 'flakyFailure') || firstChild(element, 'flakyError')),
      output: output || '',
    };
  });
  return {
    file: file.name,
    url: file.url,
    lastModified: file.lastModified,
    name: root.getAttribute('name'),
    tests: toNumber(root.getAttribute('tests')),
    failures: toNumber(root.getAttribute('failures')),
    errors: toNumber(root.getAttribute('errors')),
    skipped: toNumber(root.getAttribute('skipped')),
    flakes: toNumber(root.getAttribute('flakes')),
    time: toNumber(root.getAttribute('time')),
    reportFormatVersion: root.getAttribute('version'),
    properties,
    cases,
    output: outputs.join('\n'),
  };
}

function firstChild(element, name) {
  for (const child of element.children) {
    if (child.nodeName === name) {
      return child;
    }
  }
  return null;
}

function directChildText(element, name) {
  const child = firstChild(element, name);
  return child ? child.textContent : '';
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}
