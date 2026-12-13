// Test effectiveness lens: JaCoCo coverage.

import { stackedBarChart } from '../../components/charts.js';
import { section } from '../../core/ui.js';
import { readJacoco } from '../jacoco-evidence.js';
import { defineLens } from '../shared.js';
import { assessTestEffectiveness, shortPackage } from './assess.js';

const SERIES = [{ key: 'covered', label: 'Covered lines', className: 's1' }, { key: 'missed', label: 'Missed lines', className: 's2' }];

export const { judges, collect, summary, renderSummary } = defineLens({
  judges: ['branch-coverage', 'line-coverage'],
  read: readJacoco,
  assess: assessTestEffectiveness,
  visualise: ({ packages }, context) => packages.length > 0 && section('Lines by package', null, stackedBarChart({
    ariaLabel: 'Covered and missed lines by package',
    series: SERIES,
    valueFormat: String,
    rows: packages.map(({ name, lines }) => ({ id: name, label: shortPackage(name), title: name, segments: [{ key: 'covered', value: lines.covered }, { key: 'missed', value: lines.missed }] })),
    onSelect: (row) => openPackage(context, row.id),
  })),
});

function openPackage(context, name) {
  const report = context.reports.get('jacoco')?.html;
  if (report?.available) {
    window.open(new URL(`${name}/index.html`, new URL(report.url, window.location.href)), '_blank', 'noopener');
  }
}
