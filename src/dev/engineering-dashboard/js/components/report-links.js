// Report entries: one card for the library, one compact line for contextual links.

import { enforcedCheckstyle, siteCheckstyle } from '../core/checkstyle-provenance.js';
import { AVAILABILITY } from '../core/reports.js';
import { age, el, externalLink } from '../core/ui.js';
import { infoButton } from './info.js';

const STATUS_LABEL = {
  [AVAILABILITY.AVAILABLE]: 'Available',
  [AVAILABILITY.NO_HTML]: 'No HTML report',
  [AVAILABILITY.UNAVAILABLE]: 'Unavailable',
};

function links(entry) {
  const result = [];
  if (entry.status === AVAILABILITY.AVAILABLE) {
    result.push({ url: entry.html?.url || entry.live?.path, label: entry.item.label, primary: true });
  }
  entry.extraHtml.forEach((artifact) => result.push({ url: artifact.url, label: artifact.label.replace(/^Maven /, '') }));
  entry.data.filter((artifact) => artifact.available).forEach((artifact) => result.push({ url: artifact.url, label: artifact.path.split('/').pop() }));
  if (entry.live?.available && !result.some((link) => link.url === entry.live.path)) {
    result.push({ url: entry.live.path, label: 'live endpoint' });
  }
  return result;
}

export function reportCard(entry, context) {
  const all = links(entry);
  const primary = all.find((link) => link.primary);
  const extras = all.filter((link) => !link.primary);
  const written = [entry.html, ...entry.data].find((artifact) => artifact?.available)?.lastModified;
  return el('li', { class: `report s-${entry.status}` },
    el('div', { class: 'report-line' },
      el('span', { class: `status-dot s-${entry.status}`, role: 'img', 'aria-label': STATUS_LABEL[entry.status], title: STATUS_LABEL[entry.status] }),
      primary ? externalLink(primary.url, primary.label, { class: 'report-title' }) : el('span', { class: 'report-title' }, entry.item.label),
      infoButton(`tools.${entry.item.tool}`, entry.item.label)),
    extras.length ? el('div', { class: 'report-extras small' }, extras.map((link) => externalLink(link.url, link.label))) : null,
    entry.reason ? el('div', { class: 'small muted' }, entry.reason) : null,
    entry.item.provenance ? provenance(entry, context) : null,
    written && !entry.item.noReport ? el('div', { class: 'small muted' }, `Written ${age(written)}`, entry.testReports?.files?.length ? ` · ${entry.testReports.files.length} XML files` : '') : null);
}

export function reportLine(entry) {
  const all = links(entry);
  return el('li', {},
    el('span', { class: `status-dot s-${entry.status}`, role: 'img', 'aria-label': STATUS_LABEL[entry.status], title: STATUS_LABEL[entry.status] }), ' ',
    all[0]?.primary ? externalLink(all[0].url, `${entry.item.label} ↗`) : [entry.item.label, all.length ? [' (', externalLink(all[0].url, all[0].label), ')'] : null],
    ' ', infoButton(`tools.${entry.item.tool}`, entry.item.label));
}

const PROVENANCE = {
  'checkstyle-enforced': async (entry, { client }) => {
    const [resultXml, rulesetXml, pomText] = await Promise.all(['checkstyle-xml', 'checkstyle-ruleset', 'pom'].map((id) => client.artifact(id)));
    return enforcedCheckstyle({ resultXml, rulesetXml, pomText });
  },
  'checkstyle-site': async (entry, { client }) => {
    const response = entry.html?.available ? await client.text(entry.html.url) : null;
    return response?.ok ? siteCheckstyle(response.body) : null;
  },
};

function provenance(entry, context) {
  const box = el('div', { class: 'small report-provenance' }, 'Reading ruleset…');
  PROVENANCE[entry.item.provenance](entry, context).then((found) => {
    if (!found) {
      box.textContent = 'The ruleset behind this result could not be identified, so its count should not be interpreted.';
      return;
    }
    box.replaceChildren(
      el('div', {}, el('strong', {}, found.ruleset), ` · ${found.violations ?? 'unknown'} violations`),
      el('div', { class: 'muted' }, `${found.enforced ? 'Enforced by the build' : 'Not enforced'}: ${found.detail}. Checkstyle ${found.version || 'version unknown'}. ${found.scope}`));
  });
  return box;
}
