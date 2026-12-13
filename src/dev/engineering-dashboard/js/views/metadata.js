// Assessment metadata. Every value names its source.

import { withInfo } from '../components/info.js';
import { declaredToolVersions, parseProperties, parseSbom } from '../core/build-metadata.js';
import { changedSince } from '../core/freshness.js';
import { age, disclosure, el, list, section, table, timestamp } from '../core/ui.js';

// Reports whose content depends on Java sources. Others, such as the SBOM, do not.
const CODE_REPORTS = new Set(['jacoco-xml', 'jacoco-csv', 'jacoco-html', 'surefire-html', 'checkstyle-html', 'checkstyle-xml']);

export function metadataView(model, rest) {
  if (rest.length) {
    return null;
  }
  const { client, manifest, runtime } = model.context;
  const container = el('div', {}, el('p', { class: 'muted' }, 'Reading build metadata…'));
  Promise.all(['git-properties', 'build-info', 'pom', 'sbom-json'].map((id) => client.artifact(id))).then(([git, build, pomText, sbom]) => {
    container.replaceChildren(...renderMetadata({
      manifest,
      runtime,
      testing: model.lenses.find((entry) => entry.lens.id === 'functional-correctness')?.result,
      gitProperties: parseProperties(git),
      buildInfo: parseProperties(build),
      pomText,
      sbom: parseSbom(sbom),
      assessedAt: model.assessedAt,
    }).filter(Boolean));
  });
  return { title: 'Assessment metadata', content: [container] };
}

function renderMetadata({ manifest, runtime, testing, gitProperties, buildInfo, pomText, sbom, assessedAt }) {
  const allSources = manifest?.sources ? [...manifest.sources.main, ...manifest.sources.test] : null;
  const env = testing?.environment || {};
  const versionRows = [
    ['Application version', runtime.info?.build?.version || buildInfo['build.version'] || 'unknown', runtime.info?.build?.version ? 'Actuator info (running build)' : 'build-info.properties'],
    ['Git commit (running build)', runtime.commit || 'unknown', 'Actuator info'],
    ['Git commit (test reports)', env.commitAbbrev ? `${env.commitAbbrev}${env.dirty?.includes('true') ? ' (dirty)' : ''}` : 'unknown', 'Surefire XML properties'],
    ['Git commit (git.properties)', gitProperties['git.commit.id.abbrev'] ? `${gitProperties['git.commit.id.abbrev']}${gitProperties['git.dirty'] === 'true' ? ' (dirty)' : ''}` : 'unknown', 'target/classes/git.properties'],
    ['Commit time', runtime.commitTime || gitProperties['git.commit.time'] || 'unknown', 'Actuator info / git.properties'],
    ['Build time (as recorded)', runtime.info?.build?.time || buildInfo['build.time'] || 'unknown', 'Pinned by project.build.outputTimestamp for reproducible builds. Not the real build time.'],
    ['Assessment time', timestamp(assessedAt), 'This page load'],
    ['Java: tests ran on', env.javaVersions?.length ? `${env.javaVersions.join(', ')} (${env.javaVendors.join(', ')})` : 'unknown', 'Surefire XML properties'],
    ['Java: build target', runtime.javaTarget || buildInfo['build.java.target'] || 'unknown', 'build-info'],
    ['Java: running application', runtime.runtimeJava || 'unknown', 'Actuator jvm.info metric'],
  ].map(([label, value, source]) => el('tr', {}, el('th', { scope: 'row' }, label), el('td', {}, el('code', {}, value)), el('td', { class: 'small muted' }, source)));

  const tools = [
    ...declaredToolVersions(pomText),
    testing?.infrastructure?.testcontainersVersion ? { tool: 'Testcontainers', version: testing.infrastructure.testcontainersVersion, source: 'Test logs' } : null,
    testing?.infrastructure?.dockerServerVersion ? { tool: 'Docker server', version: testing.infrastructure.dockerServerVersion, source: 'Test logs' } : null,
    env.reportFormatVersions?.length ? { tool: 'Surefire report format', version: env.reportFormatVersions.join(', '), source: 'Surefire XML' } : null,
    ...(sbom?.tools || []).map((tool) => ({ tool: tool.name, version: tool.version, source: `bom.json (CycloneDX ${sbom.specVersion})` })),
  ].filter(Boolean).map((tool) => el('tr', {}, el('td', {}, tool.tool), el('td', {}, el('code', {}, tool.version)), el('td', { class: 'small muted' }, tool.source)));

  const commitTime = Date.parse(runtime.commitTime || gitProperties['git.commit.time'] || '');
  const artifactRows = (manifest?.artifacts || []).map((artifact) => {
    const modified = Date.parse(artifact.lastModified || '');
    const changed = changedSince(allSources, modified);
    let verdict = '';
    if (artifact.available && CODE_REPORTS.has(artifact.id)) {
      if (Number.isNaN(modified) || Number.isNaN(commitTime)) {
        verdict = 'unknown';
      } else if (modified < commitTime) {
        verdict = 'stale: older than the commit';
      } else {
        verdict = changed.length ? `partial: ${changed.length} Java files changed since` : (allSources ? 'current' : 'unknown: no source list');
      }
    }
    return el('tr', { class: artifact.available ? '' : 'row-missing' },
      el('td', {}, artifact.label),
      el('td', {}, el('code', {}, artifact.path || artifact.candidates[0])),
      el('td', {}, artifact.available ? timestamp(artifact.lastModified) : 'not found'),
      el('td', {}, artifact.available ? age(artifact.lastModified) : ''),
      el('td', { class: /^(stale|partial)/.test(verdict) ? 'warn' : '' }, verdict));
  });

  const missingSources = [
    ...(manifest?.artifacts || []).filter((artifact) => !artifact.available).map((artifact) => `${artifact.label}: searched ${artifact.candidates.join(', ')}`),
    !runtime.endpoints ? 'Actuator index: unreachable' : null,
    !runtime.infoAvailable ? 'Actuator info: unavailable' : null,
    !manifest?.sources ? 'Source file inventory: not provided by the running application' : null,
  ].filter(Boolean);

  return [
    el('p', { class: `freshness f-${testing?.freshness.verdict || 'unknown'}` }, withInfo(`Test evidence: ${testing?.freshness.verdict || 'unknown'}`, 'metrics.evidence.freshness')),
    testing ? list(testing.freshness.reasons, 'small') : null,
    missingSources.length
      ? section('Missing data sources', null, list(missingSources, 'small'))
      : el('p', { class: 'small muted' }, 'No configured data source is missing.'),
    section('Build and environment', null, table(['Item', 'Value', 'Source'], versionRows, { className: 'kv' })),
    disclosure(`Report files (${artifactRows.length})`,
      el('p', { class: 'small muted' }, 'Freshness compares file times with the commit and with every Java source file. The “Last Published” date inside the Maven HTML reports is pinned for reproducible builds and is not used.'),
      table(['Artifact', 'Path', 'Last modified', 'Age', 'Freshness'], artifactRows)),
    disclosure(`Tool versions (${tools.length})`, table(['Tool', 'Version', 'Source'], tools)),
  ];
}
