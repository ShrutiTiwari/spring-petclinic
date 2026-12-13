// Renders exactly one view into <main>: breadcrumbs, title, notices and content.

import { href } from '../core/router.js';
import { el } from '../core/ui.js';
import { resolveView } from '../views/index.js';

function notFound() {
  return {
    title: 'View not found',
    content: [el('p', {}, 'This address does not match any view, lens or finding. ', el('a', { href: href('overview') }, 'Go to the Overview'))],
  };
}

export function renderPage(main, model, route, { initial }) {
  let view;
  try {
    view = resolveView(route, model) || notFound();
  } catch (error) {
    view = { title: 'This view failed to render', content: [el('p', { class: 'callout poor' }, `${error.message}. Other views are unaffected.`)] };
  }
  const heading = el('h1', { tabindex: '-1' }, view.title);
  main.replaceChildren(
    view.crumbs ? el('nav', { class: 'breadcrumbs small', 'aria-label': 'Breadcrumb' }, el('ol', {},
      view.crumbs.map((crumb) => el('li', {}, el('a', { href: crumb.href }, crumb.label))),
      el('li', { 'aria-current': 'page' }, view.title))) : '',
    heading,
    model.notices.length ? el('div', { class: 'callout attention small' }, model.notices.map((notice) => el('div', {}, notice))) : '',
    el('div', { class: 'view' }, view.content));
  document.title = `${view.title} · Engineering Health`;
  if (!initial) {
    heading.focus({ preventScroll: true });
  }
}
