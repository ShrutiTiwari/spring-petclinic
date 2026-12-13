// Small, dependency-free chart components (presentation only).
// Every mark is a focusable button that calls onSelect(datum) for drill-down, carries a
// tooltip on hover/focus, and every chart ships a table view (values never colour-only).

import { el, table } from '../core/ui.js';

// ---------------------------------------------------------------------------------
// Shared tooltip
// ---------------------------------------------------------------------------------
let tooltip = null;

function ensureTooltip() {
  if (!tooltip) {
    tooltip = el('div', { class: 'chart-tooltip', role: 'tooltip', hidden: true });
    document.body.append(tooltip);
  }
  return tooltip;
}

function attachTooltip(target, lines) {
  const show = () => {
    const tip = ensureTooltip();
    tip.replaceChildren(...lines.map((line, index) => el(index === 0 ? 'strong' : 'div', {}, line)));
    tip.hidden = false;
    const rect = target.getBoundingClientRect();
    const left = Math.min(rect.left + window.scrollX, window.scrollX + window.innerWidth - 320);
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${rect.bottom + window.scrollY + 6}px`;
  };
  const hide = () => {
    if (tooltip) {
      tooltip.hidden = true;
    }
  };
  target.addEventListener('pointerenter', show);
  target.addEventListener('pointerleave', hide);
  target.addEventListener('focus', show);
  target.addEventListener('blur', hide);
  target.addEventListener('click', hide);
}

function legend(items) {
  return el('div', { class: 'chart-legend small', 'aria-hidden': 'true' },
    items.map((item) => el('span', { class: 'legend-item' }, el('span', { class: `swatch ${item.className}` }), item.label)));
}

function tableView(headers, rows) {
  return el('details', { class: 'table-view small' },
    el('summary', {}, 'Table view'),
    table(headers, rows.map((row) => el('tr', {}, row.map((cell, index) => el('td', { class: index > 0 && typeof cell === 'string' && /^[\d.]/.test(cell) ? 'num' : '' }, cell))))));
}

function format(seconds) {
  return seconds >= 10 ? `${seconds.toFixed(1)} s` : `${seconds.toFixed(2)} s`;
}

// ---------------------------------------------------------------------------------
// Horizontal stacked bars: one row per item, segments share a single axis.
// rows: [{ id, label, title, segments: [{ key, value }], datum }]
// series: [{ key, label, className }]
// ---------------------------------------------------------------------------------
export function stackedBarChart({ rows, series, onSelect, valueFormat = format, caption, ariaLabel }) {
  const max = Math.max(...rows.map((row) => row.segments.reduce((sum, segment) => sum + segment.value, 0)), 1e-9);
  const body = el('div', { class: 'hbar-chart', role: 'list', 'aria-label': ariaLabel });
  for (const row of rows) {
    const total = row.segments.reduce((sum, segment) => sum + segment.value, 0);
    const track = el('span', { class: 'hbar-track' },
      row.segments.filter((segment) => segment.value > 0).map((segment) => {
        const definition = series.find((s) => s.key === segment.key);
        return el('span', { class: `hbar-seg ${definition.className}`, style: `width:${(segment.value / max) * 100}%` });
      }),
      el('span', { class: 'hbar-value' }, valueFormat(total)));
    const button = el('button', {
      type: 'button',
      class: 'hbar-row',
      role: 'listitem',
      'aria-label': `${row.title || row.label}: ${row.segments.map((s) => `${series.find((d) => d.key === s.key).label} ${valueFormat(s.value)}`).join(', ')}. Show evidence.`,
      onclick: () => onSelect?.(row.datum ?? row),
    }, el('span', { class: 'hbar-label', title: row.title || row.label }, row.label), track);
    attachTooltip(button, [row.title || row.label, ...row.segments.map((s) => `${series.find((d) => d.key === s.key).label}: ${valueFormat(s.value)}`), `Total: ${valueFormat(total)}`, 'Click for evidence']);
    body.append(button);
  }
  return el('figure', { class: 'chart' },
    caption ? el('figcaption', { class: 'small muted' }, caption) : null,
    series.length > 1 ? legend(series) : null,
    body,
    tableView(['Item', ...series.map((s) => s.label), 'Total'], rows.map((row) => [
      row.title || row.label,
      ...series.map((s) => valueFormat(row.segments.find((segment) => segment.key === s.key)?.value ?? 0)),
      valueFormat(row.segments.reduce((sum, segment) => sum + segment.value, 0)),
    ])));
}

// ---------------------------------------------------------------------------------
// Simple count bars (one series; identity carried by the row label).
// rows: [{ id, label, value, note, datum }]
// ---------------------------------------------------------------------------------
export function countBarChart({ rows, onSelect, unit, caption, ariaLabel }) {
  const max = Math.max(...rows.map((row) => row.value), 1);
  const body = el('div', { class: 'hbar-chart', role: 'list', 'aria-label': ariaLabel });
  for (const row of rows) {
    const button = el('button', {
      type: 'button', class: 'hbar-row wide-label', role: 'listitem',
      'aria-label': `${row.label}: ${row.value} ${unit}. ${row.note || ''} Show evidence.`,
      onclick: () => onSelect?.(row.datum ?? row),
      disabled: row.value === 0,
    },
    el('span', { class: 'hbar-label' }, row.label),
    el('span', { class: 'hbar-track' },
      row.value > 0 ? el('span', { class: 'hbar-seg s1', style: `width:${(row.value / max) * 100}%` }) : null,
      el('span', { class: 'hbar-value' }, `${row.value}`, row.note ? el('span', { class: 'muted' }, ` · ${row.note}`) : null)));
    attachTooltip(button, [row.label, `${row.value} ${unit}`, row.note, row.value ? 'Click for evidence' : null].filter(Boolean));
    body.append(button);
  }
  return el('figure', { class: 'chart' },
    caption ? el('figcaption', { class: 'small muted' }, caption) : null,
    body,
    tableView(['Category', unit, 'Notes'], rows.map((row) => [row.label, String(row.value), row.note || ''])));
}
