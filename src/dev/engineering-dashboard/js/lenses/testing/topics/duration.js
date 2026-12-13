// Topic: where test time goes.

import { stackedBarChart } from '../../../components/charts.js';
import { withInfo } from '../../../components/info.js';
import { el, seconds, table } from '../../../core/ui.js';

export const durationTopic = {
  id: 'duration',
  title: 'Test duration',
  description: 'Where test time goes: setup and container startup, or the tests themselves.',
  render(container, result) {
    const { summary } = result;
    container.append(
      el('p', {}, `Test classes took ${seconds(summary.suiteTime, 1)} in total. Test methods account for ${seconds(summary.caseTime, 1)}; the other ${seconds(summary.fixtureOverhead, 1)} is setup such as Spring contexts, containers and image pulls.`),
      el('h2', {}, withInfo('Slowest test classes', 'metrics.tests.slowestClasses')),
      stackedBarChart({
        rows: result.slowestClasses.map((entry) => ({ id: entry.name, label: entry.simpleName, title: entry.simpleName, segments: [{ key: 'overhead', value: entry.overhead }, { key: 'methods', value: entry.caseTime }] })),
        series: [{ key: 'overhead', label: 'Setup', className: 's2' }, { key: 'methods', label: 'Test methods', className: 's1' }],
        ariaLabel: 'Slowest test classes, split into setup and test methods',
      }),
      el('h2', {}, withInfo('Slowest individual tests', 'metrics.tests.slowestTests')),
      table(['Test', 'Time', 'Status'], result.slowestTests.map((entry) => el('tr', {},
        el('td', {}, el('code', {}, `${entry.simpleClassName}.${entry.name}`)),
        el('td', { class: 'num' }, seconds(entry.time, 3)),
        el('td', {}, entry.status)))),
      el('p', { class: 'small muted' }, 'Method times exclude class-level setup.'));
  },
};
