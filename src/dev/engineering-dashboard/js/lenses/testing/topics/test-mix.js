// Topic: test styles, and the rule that classified each class.

import { countBarChart } from '../../../components/charts.js';
import { href } from '../../../core/router.js';
import { disclosure, el, table } from '../../../core/ui.js';

export const testMixTopic = {
  id: 'test-mix',
  title: 'Test mix',
  description: 'How many tests run as plain unit tests, in a Spring slice, in a full context or over real HTTP.',
  render(container, result) {
    const { byStyle } = result.classification;
    container.append(
      el('p', { class: 'small muted' }, 'Shown for understanding, not judged: the policy defines no target mix. Select a bar to list those tests.'),
      countBarChart({
        rows: byStyle.filter((style) => style.tests > 0).map((style) => ({
          id: style.id, label: style.label, value: style.tests, datum: style,
          note: style.dockerTests ? `${style.dockerTests} need Docker` : '',
        })),
        unit: 'tests',
        ariaLabel: 'Tests by style',
        onSelect: (style) => { window.location.hash = href(['lenses', 'functional-correctness', 'test-explorer'], { filter: `style:${style.id}` }); },
      }),
      disclosure('What each style means', el('dl', { class: 'facts' }, byStyle.map((style) => [el('dt', {}, style.label), el('dd', {}, style.description)]))),
      renderClassification(result));
  },
};

function renderClassification(result) {
  const rows = [...result.classification.perClass]
    .sort((a, b) => a.category.localeCompare(b.category) || a.simpleName.localeCompare(b.simpleName))
    .map((entry) => el('tr', {},
      el('td', {}, el('code', { title: entry.name }, entry.simpleName)),
      el('td', {}, el('span', { class: `category cat-${entry.category}` }, entry.category)),
      el('td', {}, entry.styleLabel, entry.infrastructure ? el('div', { class: 'small muted' }, entry.infrastructure.label) : null),
      el('td', {}, String(entry.tests)),
      el('td', { class: 'small' }, el('code', {}, entry.ruleId), ' ', entry.reason, entry.sourceAvailable ? '' : ' (source unavailable)')));
  return disclosure(`Show the rule that classified each of the ${result.classification.perClass.length} classes`,
    el('p', { class: 'small muted' }, 'Rules come from config/testing-lens.json, and the first match wins. In classes that make real HTTP calls, the chart above counts each method by what it does.'),
    table(['Class', 'Category', 'Style', 'Tests', 'Matched rule'], rows));
}
