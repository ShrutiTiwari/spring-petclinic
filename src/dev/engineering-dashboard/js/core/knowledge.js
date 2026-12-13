// Knowledge layer (pure): parses the metrics catalogue markdown and merges it with the
// dashboard's educational supplement. The catalogue is the source of truth; the supplement
// only fills fields the catalogue does not cover.

const SCALAR_FIELDS = {
  'Source': 'source',
  'Definition': 'definition',
  'Why it matters': 'why',
  'Calculation': 'calculation',
  'Limitations': 'limitations',
};

const LIST_FIELDS = {
  'Key metrics': 'keyMetrics',
  'Key signals': 'keySignals',
  'Investigate': 'investigate',
};

/**
 * Parse the catalogue into lens sections and metric entries.
 * @returns {{ lenses: Map<string, string[]>, entries: Map<string, object> }}
 */
export function parseCatalogue(markdown) {
  const lenses = new Map();
  const entries = new Map();
  let lens = null;
  let entry = null;
  let list = null;

  for (const rawLine of (markdown || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    const lensHeading = /^##\s+\d+\.\s+(.+)$/.exec(line);
    if (lensHeading) {
      lens = lensHeading[1].trim();
      lenses.set(lens, []);
      entry = null;
      list = null;
      continue;
    }
    const metricHeading = /^###\s+(.+)$/.exec(line);
    if (metricHeading) {
      entry = { title: metricHeading[1].trim(), lens, fields: {}, lists: {} };
      entries.set(entry.title, entry);
      if (lens && lenses.has(lens)) {
        lenses.get(lens).push(entry.title);
      }
      list = null;
      continue;
    }
    if (/^#{1,2}\s/.test(line)) {
      entry = null;
      list = null;
      continue;
    }
    if (!entry || line === '') {
      continue;
    }
    const item = /^[-*]\s+(.+)$/.exec(line);
    if (item && list) {
      entry.lists[list].push(stripPeriod(item[1]));
      continue;
    }
    const field = /^([A-Za-z ]+):\s*(.*)$/.exec(line);
    if (field) {
      const name = field[1].trim();
      if (LIST_FIELDS[name]) {
        list = LIST_FIELDS[name];
        entry.lists[list] = [];
        continue;
      }
      if (SCALAR_FIELDS[name]) {
        entry.fields[SCALAR_FIELDS[name]] = field[2].trim();
        list = null;
        continue;
      }
    }
    // Continuation prose belongs to the most recent scalar field, if any.
    list = null;
  }
  return { lenses, entries };
}

function stripPeriod(text) {
  return text.replace(/\.$/, '');
}

export const EXPLANATION_FIELDS = [
  { key: 'measures', label: 'What it measures', catalogue: (e) => e.fields.definition },
  { key: 'why', label: 'Why it matters', catalogue: (e) => e.fields.why },
  { key: 'calculation', label: 'How it is calculated', catalogue: (e) => e.fields.calculation },
  { key: 'interpretation', label: 'How to interpret it', catalogue: () => undefined },
  { key: 'mistakes', label: 'Common interpretation mistakes', catalogue: () => undefined },
  { key: 'limitations', label: 'Limitations', catalogue: (e) => e.fields.limitations },
  { key: 'decisions', label: 'Engineering decisions it can inform', catalogue: () => undefined },
  { key: 'investigate', label: 'How to investigate further', catalogue: (e) => e.lists.investigate },
];

export const TOOL_FIELDS = [
  { key: 'history', label: 'History' },
  { key: 'purpose', label: 'Purpose' },
  { key: 'industryUsage', label: 'Typical industry usage' },
  { key: 'alternatives', label: 'Alternatives' },
];

/**
 * Build the explanation for a knowledge key ('tools.<id>' or 'metrics.<id>' or a bare
 * catalogue title). Each field carries its provenance: 'catalogue', 'dashboard' or 'missing'.
 */
export function createKnowledge(catalogue, education) {
  function lookup(key) {
    const [group, ...rest] = key.split('.');
    const id = rest.join('.');
    if (group === 'tools' && education.tools[id]) {
      return { kind: 'tool', id, supplement: education.tools[id] };
    }
    if (group === 'metrics' && education.metrics[id]) {
      return { kind: 'metric', id, supplement: education.metrics[id] };
    }
    if (group === 'catalogue' && catalogue.entries.has(id)) {
      return { kind: 'metric', id, supplement: { title: id, catalogue: id } };
    }
    return null;
  }

  function explain(key) {
    const found = lookup(key);
    if (!found) {
      return { key, title: key, kind: 'unknown', fields: [], toolFields: [], catalogueSection: null, source: null };
    }
    const { supplement } = found;
    const entry = supplement.catalogue ? catalogue.entries.get(supplement.catalogue) : null;
    const fields = EXPLANATION_FIELDS.map((field) => {
      const values = [];
      const fromCatalogue = entry ? field.catalogue(entry) : undefined;
      if (hasContent(fromCatalogue)) {
        values.push({ source: 'catalogue', value: fromCatalogue });
      }
      if (hasContent(supplement[field.key])) {
        values.push({ source: 'dashboard', value: supplement[field.key] });
      }
      return { key: field.key, label: field.label, values };
    });
    const toolFields = found.kind === 'tool'
      ? TOOL_FIELDS.map((field) => ({
          key: field.key,
          label: field.label,
          values: hasContent(supplement[field.key]) ? [{ source: 'dashboard', value: supplement[field.key] }] : [],
        }))
      : [];
    return {
      key,
      title: supplement.title || found.id,
      kind: found.kind,
      fields,
      toolFields,
      catalogueSection: supplement.catalogue && entry ? supplement.catalogue : null,
      catalogueMissing: Boolean(supplement.catalogue && !entry),
      source: entry?.fields.source || null,
    };
  }

  function lensMetrics(lensTitle) {
    return catalogue.lenses.get(lensTitle) || [];
  }

  /** Every report, tool and metric with its own explanation, for the learning index. */
  function index() {
    const entry = (group) => ([id, value]) => ({ key: `${group}.${id}`, title: value.title || id });
    const covered = new Set(Object.values(education.metrics).map((value) => value.catalogue));
    return {
      tools: Object.entries(education.tools).map(entry('tools')),
      metrics: Object.entries(education.metrics).map(entry('metrics')),
      catalogue: [...catalogue.entries.keys()].filter((title) => !covered.has(title)).map((title) => ({ key: `catalogue.${title}`, title })),
    };
  }

  return { explain, index, lensMetrics, has: (key) => lookup(key) !== null };
}

function hasContent(value) {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  return typeof value === 'string' && value.trim() !== '';
}
