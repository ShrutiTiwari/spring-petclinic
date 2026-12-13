// Topic: every test class and method, filtered by deep link or name.

import { withInfo } from '../../../components/info.js';
import { href } from '../../../core/router.js';
import { el, externalLink, seconds, table, timestamp } from '../../../core/ui.js';
import { simpleName } from '../extract.js';

const PATH = ['lenses', 'functional-correctness', 'test-explorer'];
const FILTERS = [['all', 'All'], ['passed', 'Passed'], ['failed', 'Failed'], ['error', 'Errors'], ['skipped', 'Skipped'], ['category:unit', 'Unit'], ['category:integration', 'Integration'], ['category:unclassified', 'Unclassified']];

export const explorerTopic = {
  id: 'test-explorer',
  title: 'Test explorer',
  description: 'Find any test class or method, with its status, time, logged SQL and failure message.',
  render(container, result, context, query) {
    const style = result.classification.byStyle.find((candidate) => `style:${candidate.id}` === query.filter);
    const known = style || FILTERS.some(([id]) => id === query.filter);
    const state = { filter: known ? query.filter : 'all', style, query: '' };
    const rerender = () => container.replaceChildren(renderExplorer(result, state, rerender));
    rerender();
  },
};

function renderExplorer(result, state, rerender) {
  const classification = new Map(result.classification.perClass.map((entry) => [entry.name, entry]));
  const sqlByClass = new Map(result.sql.map((entry) => [entry.name, entry]));
  const controls = el('div', { class: 'filters', role: 'toolbar', 'aria-label': 'Filter tests' },
    FILTERS.map(([id, label]) => el('a', { class: state.filter === id ? 'filter active' : 'filter', 'aria-current': state.filter === id ? 'true' : null, href: href(PATH, { filter: id }) }, label)),
    el('input', { type: 'search', placeholder: 'Filter by class or test name', value: state.query, 'aria-label': 'Filter by name', oninput: (event) => { state.query = event.target.value; const position = event.target.selectionStart; rerender(); const input = document.querySelector('.filters input'); input.focus(); input.setSelectionRange(position, position); } }));

  const query = state.query.trim().toLowerCase();
  const matchesFilter = (suite, testCase) => (state.style
    ? result.classification.methodStyles.get(suite.name)?.get(testCase.name)?.style === state.style.id
    : state.filter === 'all' || state.filter.startsWith('category:') || testCase.status === state.filter);
  const matchesCase = (suite) => (testCase) => matchesFilter(suite, testCase)
    && (!query || testCase.name.toLowerCase().includes(query) || (testCase.className || '').toLowerCase().includes(query));

  const suites = result.suites.filter((suite) => {
    if (state.filter.startsWith('category:') && classification.get(suite.name)?.category !== state.filter.slice(9)) {
      return false;
    }
    return suite.cases.some(matchesCase(suite)) || (!query && state.filter === 'all');
  });

  const rows = suites.map((suite) => {
    const cases = suite.cases.filter(matchesCase(suite));
    const sql = sqlByClass.get(suite.name);
    const entry = classification.get(suite.name);
    const status = suite.failures + suite.errors > 0 ? 'Poor' : (suite.skipped > 0 ? 'Needs Attention' : 'Good');
    const methodRows = cases.map((testCase) => {
      const caseSql = sql?.perCase.find((c) => c.name === testCase.name)?.count;
      return el('tr', { class: `status-${testCase.status}` },
        el('td', {}, el('code', {}, testCase.name)),
        el('td', {}, testCase.status, testCase.flaky ? ' (flaky)' : ''),
        el('td', { class: 'num' }, seconds(testCase.time, 3)),
        el('td', { class: 'num' }, sql ? String(caseSql ?? 0) : el('span', { class: 'muted', title: 'SQL logging not enabled for this class' }, '—')),
        el('td', { class: 'small' }, testCase.message ? el('details', {}, el('summary', {}, `${testCase.type || ''} ${testCase.message}`.trim()), el('pre', {}, testCase.detail || '')) : ''));
    });
    return el('details', { class: 'class-row' },
      el('summary', {},
        el('span', { class: `dot d-${status === 'Good' ? 'good' : status === 'Poor' ? 'poor' : 'attention'}`, 'aria-hidden': 'true' }),
        el('code', { title: suite.name }, simpleName(suite.name)),
        el('span', { class: `category cat-${entry?.category}` }, entry?.category || 'unclassified'),
        el('span', { class: 'small muted' }, `${suite.tests} tests · ${suite.failures} failed · ${suite.errors} errors · ${suite.skipped} skipped · ${seconds(suite.time)}`),
        el('span', { class: 'small' }, externalLink(suite.url, 'XML'))),
      el('div', { class: 'class-body' },
        el('p', { class: 'small muted' }, `${entry?.subtype || ''}. Report written ${timestamp(suite.lastModified)}.`),
        table(['Test method', 'Status', 'Time', withInfo('SQL lines', 'metrics.tests.sqlStatements'), 'Message'], methodRows)));
  });
  return el('div', {}, controls,
    el('p', { class: 'small muted' }, `${suites.length} classes, ${suites.reduce((sum, suite) => sum + suite.cases.filter(matchesCase(suite)).length, 0)} tests shown${state.style ? ` · style: ${state.style.label}` : ''}.`),
    rows.length ? rows : el('p', { class: 'muted' }, 'No tests match this filter.'));
}
