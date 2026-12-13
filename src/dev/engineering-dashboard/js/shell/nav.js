// Persistent navigation. Lens entries come from the model, so a new lens needs no change here.

import { EVIDENCE } from '../core/evidence-state.js';
import { href } from '../core/router.js';
import { el } from '../core/ui.js';

export function createNav(container, toggle, model) {
  const states = model.context.config.policy.evidenceStates.states;
  const link = (path, label, marker, description) => el('li', {}, el('a', { href: href(path), dataset: { path: path.join('/') } },
    el('span', { class: 'nav-label' }, label),
    marker ? el('span', { class: `nav-marker ${marker.tone}`, title: description, 'aria-label': description }, marker.text) : null));
  const risks = model.findings.risks.length;
  const count = (value) => ({ tone: 'attention', text: String(value) });

  container.replaceChildren(
    el('ul', {},
      link(['overview'], 'Overview'),
      link(['findings'], 'Findings', risks ? count(risks) : null, `${risks} confirmed risks`)),
    el('a', { class: 'nav-heading', href: href('lenses'), dataset: { path: 'lenses', exact: 'true' } }, 'Lenses'),
    el('ul', {}, model.lenses.map((entry) => link(
      ['lenses', entry.lens.id], entry.lens.title,
      entry.risks.length ? count(entry.risks.length) : (entry.evidenceState === EVIDENCE.ASSESSED ? null : { tone: '', text: '–' }),
      entry.risks.length ? `${entry.risks.length} confirmed risks` : states[entry.evidenceState].label))),
    el('ul', { class: 'nav-secondary' },
      link(['reports'], 'Report Library'),
      link(['metadata'], 'Metadata'),
      link(['learn'], 'Learn')));

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    container.classList.toggle('open', open);
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  container.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setOpen(false);
      toggle.focus();
    }
  });

  /** Mark the current entry and close the menu on narrow screens. */
  return function select(path) {
    setOpen(false);
    const current = path.join('/');
    for (const anchor of container.querySelectorAll('a[data-path]')) {
      const own = anchor.dataset.path;
      const active = own === current || (!anchor.dataset.exact && current.startsWith(`${own}/`));
      anchor.toggleAttribute('data-active', active);
      if (active) {
        anchor.setAttribute('aria-current', own === current ? 'page' : 'true');
      } else {
        anchor.removeAttribute('aria-current');
      }
    }
  };
}
