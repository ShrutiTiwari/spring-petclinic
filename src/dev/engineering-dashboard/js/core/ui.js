// Presentation helpers. All report-derived text is inserted with textContent, never as HTML.

export function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes || {})) {
    if (value === undefined || value === null || value === false) {
      continue;
    }
    if (name === 'class') {
      element.className = value;
    } else if (name === 'dataset') {
      Object.assign(element.dataset, value);
    } else if (name.startsWith('on') && typeof value === 'function') {
      element.addEventListener(name.slice(2), value);
    } else if (value === true) {
      element.setAttribute(name, '');
    } else {
      element.setAttribute(name, String(value));
    }
  }
  append(element, children);
  return element;
}

function append(element, children) {
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) {
      continue;
    }
    element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

const STATE_CLASS = {
  'Good': 'good',
  'Needs Attention': 'attention',
  'Poor': 'poor',
  'Not Assessed': 'unassessed',
  'Not Applicable': 'na',
};

export function badge(state) {
  if (!state) {
    return el('span', { class: 'badge info', title: 'No policy rule applies: shown for understanding, not judged.' }, 'Informational');
  }
  return el('span', { class: `badge ${STATE_CLASS[state] || 'unassessed'}` }, state);
}

export function confidenceTag(confidence) {
  if (!confidence) {
    return null;
  }
  return el('span', { class: `confidence c-${confidence.level.toLowerCase()}`, title: [confidence.definition, ...confidence.reasons].filter(Boolean).join('\n') }, `${confidence.level} confidence`);
}

export function provenanceTag(kind) {
  const labels = {
    'build-snapshot': 'Build snapshot',
    'live-runtime': 'Live runtime',
    'source-scan': 'Source scan',
    'log-derived': 'Log-derived',
    'manual': 'Manual observation',
  };
  return el('span', { class: `provenance p-${kind}` }, labels[kind] || kind);
}

export function externalLink(url, label, attributes = {}) {
  if (!url) {
    return el('span', { class: 'muted' }, label);
  }
  return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', ...attributes }, label);
}

/** A collapsed block of secondary detail. */
export function disclosure(summary, ...content) {
  return el('details', { class: 'inline-details' }, el('summary', {}, summary), ...content);
}

export function section(title, description, ...content) {
  return el('section', { class: 'subsection' },
    el('h2', {}, title),
    description ? el('p', { class: 'muted small' }, description) : null,
    ...content);
}

export function list(items, className = '') {
  const values = (items || []).filter(Boolean);
  if (values.length === 0) {
    return null;
  }
  return el('ul', { class: className }, values.map((item) => el('li', {}, item)));
}

export function table(headers, rows, { className = '', caption } = {}) {
  // The wrapper scrolls on narrow screens, so a wide table never widens the page.
  return el('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': caption || `Table: ${headers.filter((h) => typeof h === 'string' && h).join(', ')}` },
    el('table', { class: `data ${className}` },
      caption ? el('caption', {}, caption) : null,
      el('thead', {}, el('tr', {}, headers.map((header) => el('th', { scope: 'col' }, header)))),
      el('tbody', {}, rows)));
}

export function seconds(value, digits = 2) {
  return value === null || value === undefined || Number.isNaN(value) ? 'n/a' : `${value.toFixed(digits)} s`;
}

export function percent(value) {
  return value === null || value === undefined ? 'n/a' : `${value.toFixed(1)}%`;
}

export function age(isoOrHttpDate, now = Date.now()) {
  const time = Date.parse(isoOrHttpDate);
  if (Number.isNaN(time)) {
    return 'unknown age';
  }
  const minutes = Math.round((now - time) / 60000);
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 48) {
    return `${hours} h ago`;
  }
  return `${Math.round(hours / 24)} days ago`;
}

export function timestamp(value) {
  const time = Date.parse(value);
  return Number.isNaN(time) ? 'unknown' : new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
