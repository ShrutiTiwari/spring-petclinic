// Linked metric tiles.

import { el } from '../core/ui.js';
import { infoButton } from './info.js';

/** @param {{label, value, note?, learn?, href, tone?, observation?}[]} metrics */
export function metricTiles(metrics) {
  return el('ul', { class: 'tiles' }, metrics.map((metric) => el('li', { class: `tile ${metric.tone || ''}` },
    el('div', { class: 'tile-label' }, metric.label, metric.learn ? infoButton(metric.learn, metric.label) : null),
    el('a', { class: 'tile-value', href: metric.href, 'aria-label': `${metric.label}: ${metric.value}`, ...(metric.href.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' }) }, metric.value),
    metric.observation ? el('div', { class: 'tile-sub' }, 'Observed, not judged') : null,
    metric.note ? el('div', { class: 'tile-sub' }, metric.note) : null)));
}
