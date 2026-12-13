// Topic: external database integration tests.

import { infoButton, withInfo } from '../../../components/info.js';
import { badge, disclosure, el, provenanceTag, seconds } from '../../../core/ui.js';
import { simpleName } from '../extract.js';

export const databasesTopic = {
  id: 'databases',
  title: 'External databases',
  description: 'MySQL and PostgreSQL test results, and how each database is provisioned.',
  render: (container, result) => container.append(renderDatabases(result)),
};

function renderDatabases(result) {
  const infra = result.infrastructure;
  const infraLine = el('div', { class: 'evidence-header' },
    provenanceTag('log-derived'),
    el('span', {}, `Testcontainers ${infra.testcontainersVersion || 'version unknown'}`),
    el('span', {}, `Docker server ${infra.dockerServerVersion || 'version unknown'}`),
    infra.dockerOperatingSystem ? el('span', {}, infra.dockerOperatingSystem) : null,
    infra.composeFile ? el('span', {}, 'Compose file ', el('code', {}, infra.composeFile)) : null);

  const cards = result.databases.map((db) => el('article', { class: 'db-card' },
    el('header', {}, el('h2', {}, withInfo(db.label, 'metrics.tests.externalDatabase')), badge(db.assessment.state)),
    el('p', { class: 'small' }, db.assessment.reason),
    el('dl', { class: 'facts' },
      fact('Test classes', db.found ? db.classes.map((name) => el('code', { title: name }, simpleName(name))) : 'none found'),
      fact('Result', db.found ? `${db.tests} tests · ${db.executed - db.failures - db.errors} passed · ${db.failures} failed · ${db.errors} errors · ${db.skipped} skipped` : 'n/a'),
      fact('Suite time', seconds(db.time, 1))),
    disclosure('Provisioning, images, skip conditions and startup', el('dl', { class: 'facts' },
      fact(withInfo('Provisioning', 'metrics.tests.provisioning'), [db.provisioning.join(', ') || 'not detected', ' ', provenanceTag('source-scan'),
        db.provisioning.some((p) => p.startsWith('Testcontainers')) ? infoButton('tools.testcontainers', 'Testcontainers') : null,
        db.provisioning.some((p) => p.includes('Docker Compose')) ? infoButton('tools.spring-boot-docker-compose', 'Spring Boot Docker Compose') : null]),
      fact(withInfo('Declared image', 'metrics.tests.containerImages'), db.declaredImages.length
        ? db.declaredImages.map((image) => el('div', {}, el('code', {}, image.image), el('span', { class: 'small muted' }, ` (${image.source}${image.line ? `:${image.line}` : ''})`)))
        : 'none found'),
      fact('Observed image', db.observedImages.length
        ? [db.observedImages.map((image) => el('code', {}, image)), ' ', provenanceTag('log-derived')]
        : el('span', { class: 'muted' }, db.composeContainers.length ? 'Docker Compose logs do not name the image (see declared image).' : 'not found in logs')),
      db.helperImages.length ? fact('Helper containers', [db.helperImages.map((image) => el('code', {}, image)), el('div', { class: 'small muted' }, 'Started by Testcontainers for housekeeping (for example by the Docker availability check), not a database.')]) : null,
      fact(withInfo('Docker skip conditions', 'metrics.tests.dockerSkipConditions'), db.skipConditions.length
        ? db.skipConditions.map((c) => el('div', { class: 'small' }, el('strong', {}, c.outcome), ` — ${simpleName(c.className)}.java:${c.line} `, el('code', {}, c.text), el('div', { class: 'muted' }, c.effect)))
        : 'none detected'),
      fact(withInfo('Startup (log-derived)', 'metrics.tests.containerStartup'), [
        ...db.containerStarts.map((s) => el('div', { class: 'small' }, `Container ${s.image}: ${seconds(s.seconds)}`)),
        ...db.composeContainers.map((c) => el('div', { class: 'small' }, `Compose ${c.container}: ${c.from} → ${c.to ?? '?'} ${seconds(c.seconds)}`)),
        ...db.springContexts.map((c) => el('div', { class: 'small' }, `Spring context ${c.className}: ${seconds(c.seconds)}`)),
        db.containerStarts.length + db.composeContainers.length + db.springContexts.length === 0 ? 'not found in logs' : null,
        el('div', { class: 'small muted' }, 'Low confidence: parsed from one run\'s console output.'),
      ])))));
  return el('div', {}, infraLine, el('div', { class: 'db-grid' }, cards));
}

function fact(label, value) {
  return [el('dt', {}, label), el('dd', {}, value)];
}
