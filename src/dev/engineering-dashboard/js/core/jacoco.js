// JaCoCo XML extraction (pure). Reads coverage and complexity counters; judges nothing.

const TAG = /<(\/?)([\w:-]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;
const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

/**
 * @returns {{ startedAt, counters, packages, methods, consistent }} counters are keyed by
 *   type (LINE, BRANCH, COMPLEXITY, METHOD) and hold { missed, covered, total }
 * @throws when the text is not a complete JaCoCo report
 */
export function parseJacoco(text) {
  const report = { startedAt: null, counters: {}, packages: [], methods: [] };
  const stack = [];
  let closed = false;
  for (const [, closing, name, rawAttributes, selfClosing] of (text || '').matchAll(TAG)) {
    if (closing) {
      if (stack.pop()?.name !== name) {
        throw new Error('The JaCoCo XML is malformed.');
      }
      closed = name === 'report' && stack.length === 0;
      continue;
    }
    const attributes = parseAttributes(rawAttributes);
    const parent = stack.at(-1);
    const node = open(name, attributes, parent, report);
    if (!selfClosing) {
      stack.push({ name, node });
    }
  }
  if (!closed || Object.keys(report.counters).length === 0) {
    throw new Error('The JaCoCo XML is empty, truncated or not a JaCoCo report.');
  }
  return { ...report, consistent: isConsistent(report) };
}

function open(name, attributes, parent, report) {
  if (name === 'report') {
    return report;
  }
  if (name === 'sessioninfo') {
    const started = Number(attributes.start);
    if (started && (!report.startedAt || started < Date.parse(report.startedAt))) {
      report.startedAt = new Date(started).toISOString();
    }
  } else if (name === 'package') {
    const entry = { name: attributes.name.replace(/\//g, '.'), counters: {} };
    report.packages.push(entry);
    return entry;
  } else if (name === 'class') {
    return { className: attributes.name.replace(/\//g, '.'), counters: {} };
  } else if (name === 'method') {
    const method = { className: parent.node.className, name: attributes.name, line: Number(attributes.line) || null, counters: {} };
    report.methods.push(method);
    return method;
  } else if (name === 'counter' && parent?.node?.counters) {
    const missed = Number(attributes.missed);
    const covered = Number(attributes.covered);
    parent.node.counters[attributes.type] = { missed, covered, total: missed + covered };
  }
  return null;
}

function parseAttributes(raw) {
  return Object.fromEntries([...raw.matchAll(/([\w:-]+)="([^"]*)"/g)]
    .map(([, key, value]) => [key, value.replace(/&(\w+);/g, (entity, id) => ENTITIES[id] ?? entity)]));
}

// Report totals must equal the sum of the packages; otherwise the file cannot be trusted.
function isConsistent({ counters, packages }) {
  return ['LINE', 'BRANCH', 'COMPLEXITY'].every((type) => ['missed', 'covered'].every((key) =>
    (counters[type]?.[key] ?? 0) === packages.reduce((sum, entry) => sum + (entry.counters[type]?.[key] ?? 0), 0)));
}

/** Covered share in percent, or null when there is nothing to cover. */
export function coverage(counter) {
  return counter?.total > 0 ? (counter.covered / counter.total) * 100 : null;
}

/** 'OwnerController.processFindForm' from a method record. */
export function methodLabel(method) {
  const simple = method.className.split('.').pop();
  return `${simple}.${method.name === '<init>' ? 'constructor' : method.name}`;
}
