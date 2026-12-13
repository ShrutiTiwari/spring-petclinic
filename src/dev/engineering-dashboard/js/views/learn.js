// Educational information: an index, and one full explanation per report or metric.

import { href } from '../core/router.js';
import { disclosure, el, list } from '../core/ui.js';

const SOURCE = { catalogue: 'Metrics catalogue', dashboard: 'Dashboard knowledge base' };

export function learnView({ context }, [key, ...rest]) {
  if (rest.length) {
    return null;
  }
  return key ? explanation(context.knowledge, key) : index(context.knowledge);
}

function index(knowledge) {
  const { tools, metrics, catalogue } = knowledge.index();
  const links = (entries) => el('ul', { class: 'columns' }, entries.map((entry) => el('li', {}, el('a', { href: href(['learn', entry.key]) }, entry.title))));
  return {
    title: 'Learn',
    content: [
      el('p', { class: 'muted small' }, 'What each report and metric means, how to read it, and where it misleads.'),
      el('h2', {}, 'Reports and tools'), links(tools),
      el('h2', {}, 'Metrics on this dashboard'), links(metrics),
      disclosure('Other metrics in the catalogue', links(catalogue)),
    ],
  };
}

function explanation(knowledge, key) {
  if (!knowledge.has(key)) {
    return null;
  }
  const found = knowledge.explain(key);
  const field = ({ label, values }) => el('section', { class: 'explain-field' }, el('h2', {}, label),
    values.length === 0 ? el('p', { class: 'missing-knowledge small' }, 'Not documented yet.') : values.map((entry) => el('div', { class: `explain-value src-${entry.source}` },
      Array.isArray(entry.value) ? list(entry.value) : el('p', {}, entry.value),
      el('span', { class: 'source-label' }, SOURCE[entry.source]))));
  return {
    title: found.title,
    crumbs: [{ label: 'Learn', href: href('learn') }],
    content: [
      el('p', { class: 'small muted' }, [found.kind === 'tool' ? 'Report or tool' : 'Metric', found.catalogueSection ? `catalogue section “${found.catalogueSection}”` : null, found.source ? `source: ${found.source}` : null].filter(Boolean).join(' · ')),
      found.fields.map(field),
      found.toolFields.length ? disclosure('History, usage and alternatives', found.toolFields.map(field)) : null,
    ],
  };
}
