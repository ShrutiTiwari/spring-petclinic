import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { assessFreshness, assessScope } from '../js/core/freshness.js';
import { enforcedCheckstyle, siteCheckstyle } from '../js/core/checkstyle-provenance.js';
import { createKnowledge, parseCatalogue } from '../js/core/knowledge.js';
import { verifyReference } from '../js/core/manual.js';
import { declaredToolVersions, parseProperties } from '../js/core/build-metadata.js';
import { resolveReport } from '../js/core/reports.js';
import { DASHBOARD_DIR, readJson, readProjectFile } from './helpers.js';

const catalogue = parseCatalogue(readProjectFile('docs/engineering/engineering-metrics-catalog.md'));
const education = readJson('knowledge/education.json');
const knowledge = createKnowledge(catalogue, education);
const reports = readJson('config/reports.json');
const policyConfig = readJson('config/policy-rules.json');

test('catalogue parser finds every lens section and its metrics', () => {
  for (const lens of policyConfig.lenses) {
    assert.ok(catalogue.lenses.has(lens.catalogueSection), `catalogue section '${lens.catalogueSection}' missing`);
  }
  const branch = catalogue.entries.get('Branch Coverage');
  assert.equal(branch.fields.source, 'JaCoCo.');
  assert.match(branch.fields.calculation, /Covered branches/);
  assert.ok(branch.lists.investigate.includes('Untested conditional paths'));
});

test('every education entry that names a catalogue section points at a real one', () => {
  for (const group of ['tools', 'metrics']) {
    for (const [id, entry] of Object.entries(education[group])) {
      if (entry.catalogue) {
        assert.ok(catalogue.entries.has(entry.catalogue), `${group}.${id} references missing catalogue section '${entry.catalogue}'`);
      }
    }
  }
});

test('every report and tool explains all required fields', () => {
  for (const id of Object.keys(education.tools)) {
    const explanation = knowledge.explain(`tools.${id}`);
    for (const field of explanation.fields) {
      assert.ok(field.values.length > 0, `tools.${id} lacks '${field.label}'`);
    }
    for (const field of explanation.toolFields) {
      assert.ok(field.values.length > 0, `tools.${id} lacks '${field.label}'`);
    }
  }
});

test('every dashboard metric explains all required fields', () => {
  for (const id of Object.keys(education.metrics)) {
    const explanation = knowledge.explain(`metrics.${id}`);
    for (const field of explanation.fields) {
      assert.ok(field.values.length > 0, `metrics.${id} lacks '${field.label}'`);
    }
  }
});

test('every report in the Report Library has a knowledge entry', () => {
  for (const item of reports.groups.flatMap((group) => group.items)) {
    assert.ok(knowledge.has(`tools.${item.tool}`), `report ${item.id} has no tools.${item.tool} entry`);
  }
});

test('every knowledge key referenced by the dashboard code exists', () => {
  const files = [];
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      walk(path);
    } else if (entry.name.endsWith('.js')) {
      files.push(path);
    }
  });
  walk(resolve(DASHBOARD_DIR, 'js'));
  const keys = new Set();
  for (const file of files) {
    for (const match of readFileSync(file, 'utf8').matchAll(/'((?:metrics|tools)\.[A-Za-z.-]+)'/g)) {
      keys.add(match[1]);
    }
  }
  assert.ok(keys.size > 10);
  for (const key of keys) {
    assert.ok(knowledge.has(key), `code references unknown knowledge key ${key}`);
  }
});

test('every report lens id refers to a registry item', () => {
  const ids = new Set(reports.groups.flatMap((group) => group.items.map((item) => item.id)));
  for (const lens of policyConfig.lenses) {
    for (const id of lens.reportIds) {
      assert.ok(ids.has(id), `lens ${lens.id} refers to unknown report ${id}`);
    }
  }
});

test('report availability distinguishes available, no-HTML and unavailable', () => {
  const manifest = {
    artifacts: [
      { id: 'surefire-html', available: true, url: '/engineering-reports/reports/surefire.html', candidates: [] },
      { id: 'jacoco-html', available: false, candidates: ['target/site/jacoco/index.html'] },
      { id: 'sbom-json', available: true, url: '/x', path: 'target/bom.json', candidates: [] },
    ],
    testReports: { files: [] },
  };
  const runtime = { endpoints: new Set(['health', 'metrics']), metricNames: ['jvm.memory.used'] };
  const item = (id) => reports.groups.flatMap((g) => g.items).find((i) => i.id === id);
  assert.equal(resolveReport(item('surefire'), manifest, runtime).status, 'available');
  assert.equal(resolveReport(item('jacoco'), manifest, runtime).status, 'unavailable');
  assert.equal(resolveReport(item('javaformat'), manifest, runtime).status, 'no-html');
  assert.equal(resolveReport(item('cyclonedx'), manifest, runtime).status, 'no-html');
  assert.equal(resolveReport(item('jvm'), manifest, runtime).status, 'available');
  assert.equal(resolveReport(item('db'), manifest, runtime).status, 'unavailable');
  assert.equal(resolveReport(item('beans'), manifest, { endpoints: null }).status, 'unavailable');
});

test('freshness verdicts', () => {
  const scope = (extra) => ({ testClasses: 2, changedTests: [], uncoveredTests: [], changedMain: [], ...extra });
  const sameCommit = { reportCommit: '1a87d2987d2c', runningCommit: '1a87d29', reportDirty: 'false' };
  assert.equal(assessFreshness({ ...sameCommit, scope: scope() }).verdict, 'current');
  assert.equal(assessFreshness(sameCommit).verdict, 'unknown', 'a matching commit alone proves nothing about uncommitted changes');
  assert.equal(assessFreshness({ ...sameCommit, scope: scope({ changedMain: ['a.B'] }) }).verdict, 'partial');
  assert.equal(assessFreshness({ ...sameCommit, scope: scope({ uncoveredTests: ['a.BTests'] }) }).verdict, 'partial');
  assert.equal(assessFreshness({ ...sameCommit, scope: scope({ changedTests: ['a.BTests'] }) }).verdict, 'stale');
  assert.equal(assessFreshness({ reportCommit: '1a87d29', runningCommit: 'bbbbbbb' }).verdict, 'stale');
  assert.equal(assessFreshness({ reportCommit: '1a87d29', runningCommit: '1a87d29', reportDirty: 'true' }).verdict, 'unknown');
  assert.equal(assessFreshness({ lastModified: '2026-01-01T00:00:00Z', commitTime: '2026-02-01T00:00:00Z' }).verdict, 'stale');
  assert.equal(assessFreshness({}).verdict, 'unknown');
});

test('manual reference verification detects moved and drifted code', () => {
  const text = 'a\nb\n@Cacheable("vets")\nd';
  assert.equal(verifyReference(text, { line: 3, anchor: '@Cacheable("vets")' }).status, 'verified');
  assert.equal(verifyReference(text, { line: 1, anchor: '@Cacheable("vets")' }).status, 'moved');
  assert.equal(verifyReference(text, { line: 3, anchor: 'gone' }).status, 'drifted');
  assert.equal(verifyReference(null, { line: 3, anchor: 'x' }).status, 'unavailable');
});

test('every manual finding reference verifies against the current repository', () => {
  const manual = readJson('knowledge/manual-findings.json');
  const required = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];
  assert.deepEqual(manual.findings.map((f) => f.id), required);
  for (const finding of manual.findings) {
    for (const reference of finding.references) {
      const path = reference.type === 'source'
        ? `src/${reference.root}/java/${reference.className.replace(/\./g, '/')}.java`
        : reference.path;
      const result = verifyReference(readProjectFile(path), reference);
      assert.equal(result.status, 'verified', `${finding.id} ${path}:${reference.line} — ${result.message}`);
    }
  }
});

test('metadata helpers read properties and declared tool versions', () => {
  assert.deepEqual(parseProperties('a=1\n# c\ngit.commit.time=2026-12-03T09\\:52\\:21Z'), { 'a': '1', 'git.commit.time': '2026-12-03T09:52:21Z' });
  const tools = declaredToolVersions(readProjectFile('pom.xml'));
  assert.ok(tools.some((t) => t.tool === 'spring-boot-starter-parent'));
  assert.ok(tools.some((t) => t.tool === 'jacoco'));
  assert.ok(!tools.some((t) => t.tool === 'java'));
});

test('scope needs both a source inventory and report times', () => {
  assert.equal(assessScope(null, [{ name: 'a', lastModified: '2026-01-01T00:00:00Z' }]), null);
  assert.equal(assessScope({ main: [], test: [] }, []), null);
  assert.equal(assessScope({ main: [], test: [] }, [{ name: 'a', lastModified: 'not a date' }]), null);
});

test('evidence signals refer to real reports, rules and explanations', () => {
  const source = readProjectFile('src/main/java/org/springframework/samples/petclinic/engineering/EvidenceArtifacts.java');
  for (const lens of policyConfig.lenses) {
    for (const signal of lens.evidence) {
      assert.ok(knowledge.has(signal.learn), `${signal.id}: ${signal.learn}`);
      assert.ok(policyConfig.ranking.impactOrder.includes(signal.impact), signal.id);
      if (signal.source?.artifact) {
        assert.ok(source.includes(`"${signal.source.artifact}"`), `${signal.id}: unknown artifact`);
      }
      if (signal.rule && !['none', 'policy'].includes(signal.rule)) {
        assert.ok(policyConfig.rules[signal.rule], `${signal.id}: unknown rule ${signal.rule}`);
      }
      assert.equal(Boolean(signal.source), Boolean(signal.rule), `${signal.id}: collectable evidence must say whether a rule applies`);
    }
  }
});

test('each manual weakness carries ratings with a written rationale', () => {
  for (const finding of readJson('knowledge/manual-findings.json').findings.filter((f) => f.state)) {
    assert.ok(policyConfig.ranking.impactOrder.includes(finding.impact), finding.id);
    assert.ok(policyConfig.ranking.severityOrder.includes(finding.severity), finding.id);
    assert.ok(policyConfig.ranking.actionabilityOrder.includes(finding.actionability), finding.id);
    assert.ok(finding.ratingRationale, finding.id);
  }
});

test('Checkstyle results name the ruleset that produced them', () => {
  const enforced = enforcedCheckstyle({
    resultXml: '<?xml version="1.0"?><checkstyle version="12.3.1"><file name="a"></file></checkstyle>',
    rulesetXml: '<module name="com.puppycrawl.tools.checkstyle.Checker"><module name="io.spring.nohttp.checkstyle.check.NoHttpCheck"/></module>',
    pomText: readProjectFile('pom.xml'),
  });
  assert.equal(enforced.ruleset, 'NoHttpCheck');
  assert.match(enforced.detail, /src\/checkstyle\/nohttp-checkstyle\.xml/);
  assert.equal(enforced.violations, 0);
  const site = siteCheckstyle('<p>results of <a>Checkstyle</a> 12.3.1 with sun_checks.xml ruleset.</p><h2>Summary</h2><th>Files</th><th>&#160;Info</th><th>Warnings</th><th>Errors</th><td>44</td><td>0</td><td>0</td><td>428</td>');
  assert.deepEqual([site.ruleset, site.files, site.violations, site.enforced], ['sun_checks.xml', 44, 428, false]);
  assert.equal(siteCheckstyle('<html/>'), null);
  assert.equal(enforcedCheckstyle({ resultXml: 'garbage' }), null);
});
