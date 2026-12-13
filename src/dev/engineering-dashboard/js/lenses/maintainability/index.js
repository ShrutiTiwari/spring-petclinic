// Maintainability lens: JaCoCo complexity.

import { table, el, section } from '../../core/ui.js';
import { readJacoco } from '../jacoco-evidence.js';
import { defineLens } from '../shared.js';
import { assessMaintainability, covered } from './assess.js';

export const { judges, collect, summary, renderSummary } = defineLens({
  judges: ['method-complexity'],
  read: readJacoco,
  assess: assessMaintainability,
  visualise: ({ top }) => top.length > 0 && section('Most complex methods', null, table(['Method', 'Complexity', 'Coverage'], top.map((method) => el('tr', {},
    el('td', {}, el('code', {}, method.label), method.line ? el('span', { class: 'small muted' }, ` line ${method.line}`) : null),
    el('td', { class: 'num' }, String(method.complexity)),
    el('td', {}, covered(method)))))),
});
