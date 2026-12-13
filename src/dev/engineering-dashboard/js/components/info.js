// Information icons: one shared, accessible popover with a concise definition and a link to
// the full explanation. Hover or focus previews it; click pins it; Escape dismisses it.

import { href } from '../core/router.js';
import { el } from '../core/ui.js';

let knowledgeBase = null;
let popover = null;
let pinnedButton = null;

export function installInfoPopover(knowledge) {
  knowledgeBase = knowledge;
  popover = el('div', { id: 'info-popover', role: 'dialog', 'aria-modal': 'false', hidden: true, tabindex: '-1' });
  document.body.append(popover);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      hide(true);
    }
  });
  window.addEventListener('hashchange', () => dismiss());
  document.addEventListener('click', (event) => {
    if (pinnedButton && !popover.contains(event.target) && !event.target.closest('.info-button')) {
      hide(true);
    }
  });
  popover.addEventListener('mouseleave', () => {
    if (!pinnedButton) {
      hide(false);
    }
  });
}

export function infoButton(key, label) {
  const button = el('button', { type: 'button', class: 'info-button', 'aria-label': `About ${label}`, 'aria-expanded': 'false', dataset: { key } }, 'i');
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    if (pinnedButton === button) {
      hide(true);
      return;
    }
    show(button, true);
  });
  button.addEventListener('mouseenter', () => {
    if (!pinnedButton) {
      show(button, false);
    }
  });
  button.addEventListener('mouseleave', (event) => {
    if (!pinnedButton && !popover.contains(event.relatedTarget)) {
      hide(false);
    }
  });
  button.addEventListener('focus', () => {
    if (!pinnedButton) {
      show(button, false);
    }
  });
  button.addEventListener('blur', () => {
    if (!pinnedButton) {
      hide(false);
    }
  });
  return button;
}

export function withInfo(label, key) {
  return el('span', { class: 'with-info' }, label, ' ', infoButton(key, typeof label === 'string' ? label : key));
}

function show(button, pin) {
  const explanation = knowledgeBase.explain(button.dataset.key);
  popover.replaceChildren(renderPreview(explanation));
  popover.hidden = false;
  position(button);
  if (pinnedButton && pinnedButton !== button) {
    pinnedButton.setAttribute('aria-expanded', 'false');
  }
  pinnedButton = pin ? button : null;
  button.setAttribute('aria-expanded', pin ? 'true' : 'false');
  if (pin) {
    popover.focus({ preventScroll: true });
  }
}

function hide(force) {
  if (!popover || (pinnedButton && !force)) {
    return;
  }
  if (pinnedButton) {
    pinnedButton.setAttribute('aria-expanded', 'false');
    pinnedButton.focus({ preventScroll: true });
  }
  pinnedButton = null;
  popover.hidden = true;
}

/** Close without moving focus: the button may belong to a view that no longer exists. */
function dismiss() {
  pinnedButton = null;
  popover.hidden = true;
}

function position(button) {
  const rect = button.getBoundingClientRect();
  const width = Math.min(340, window.innerWidth - 24);
  popover.style.width = `${width}px`;
  const left = Math.min(Math.max(12, rect.left + window.scrollX - width / 2), window.scrollX + window.innerWidth - width - 12);
  popover.style.left = `${left}px`;
  popover.style.top = `${rect.bottom + window.scrollY + 8}px`;
}

function renderPreview(explanation) {
  const close = el('button', { type: 'button', class: 'popover-close', 'aria-label': 'Close' }, '×');
  close.addEventListener('click', () => hide(true));
  const definition = explanation.fields.find((field) => field.key === 'measures')?.values[0]?.value;
  return el('div', {},
    el('div', { class: 'popover-head' }, el('strong', {}, explanation.title), close),
    el('p', {}, definition || 'No definition is documented yet.'),
    el('a', { href: href(['learn', explanation.key]) }, 'Full explanation →'));
}
