// Startup only: load the assessment once, then let the router decide what is rendered.

import { installInfoPopover } from './components/info.js';
import { loadAssessment } from './core/assessment.js';
import { createEvidenceClient } from './core/evidence-client.js';
import { startRouter } from './core/router.js';
import { el } from './core/ui.js';
import { LENS_MODULES } from './lenses/registry.js';
import { createNav } from './shell/nav.js';
import { renderPage } from './shell/page.js';

async function start() {
  const main = document.getElementById('app');
  const model = await loadAssessment(createEvidenceClient(), LENS_MODULES);
  const { runtime, knowledge } = model.context;
  installInfoPopover(knowledge);
  document.getElementById('page-meta').textContent = [
    runtime.info?.build?.version ? `v${runtime.info.build.version}` : null,
    runtime.commit ? `commit ${runtime.commit}` : 'commit unknown',
    `assessed ${new Date(model.assessedAt).toLocaleString()}`,
  ].filter(Boolean).join(' · ');
  const selectNav = createNav(document.getElementById('nav'), document.getElementById('nav-toggle'), model);
  startRouter((route, navigation) => {
    renderPage(main, model, route, navigation);
    selectNav(route.path);
  });
}

start().catch((error) => {
  document.getElementById('app').replaceChildren(el('div', { class: 'callout poor' }, `The dashboard failed to start: ${error.message}`));
});
