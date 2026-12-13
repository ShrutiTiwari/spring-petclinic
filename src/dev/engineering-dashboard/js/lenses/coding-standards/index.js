// Coding standards lens: enforced Checkstyle, generic Checkstyle and Spring JavaFormat.

import { defineLens } from '../shared.js';
import { assessCodingStandards } from './assess.js';

export const { judges, collect, summary, renderSummary } = defineLens({
  judges: ['checkstyle-enforced'],
  assess: assessCodingStandards,
  async read({ client, manifest, runtime, reports }) {
    const site = reports.get('checkstyle-site')?.html;
    const [resultXml, rulesetXml, pomText, siteReport] = await Promise.all([
      client.artifact('checkstyle-xml'), client.artifact('checkstyle-ruleset'), client.artifact('pom'),
      site?.available ? client.text(site.url) : null,
    ]);
    return { resultXml, rulesetXml, pomText, siteHtml: siteReport?.ok ? siteReport.body : null, siteUrl: site?.available ? site.url : null, manifest, runtime };
  },
});
