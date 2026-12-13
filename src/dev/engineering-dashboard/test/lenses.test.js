import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { loadAssessment } from '../js/core/assessment.js';
import { createKnowledge, parseCatalogue } from '../js/core/knowledge.js';
import { createPolicyEngine } from '../js/core/policy-engine.js';
import { applicationStructure, assessArchitecture } from '../js/lenses/architecture/assess.js';
import { assessCodingStandards } from '../js/lenses/coding-standards/assess.js';
import { assessDatabase } from '../js/lenses/database/assess.js';
import { assessDependencies } from '../js/lenses/dependency-build/assess.js';
import { jacocoEvidence } from '../js/lenses/jacoco-evidence.js';
import { assessMaintainability } from '../js/lenses/maintainability/assess.js';
import { assessPerformance } from '../js/lenses/performance/assess.js';
import { LENS_MODULES } from '../js/lenses/registry.js';
import { assessReliability, interpretHealth } from '../js/lenses/reliability/assess.js';
import { assessSecurity, endpointIds } from '../js/lenses/security/assess.js';
import { assessTestEffectiveness } from '../js/lenses/test-effectiveness/assess.js';
import { selectOverview } from '../js/views/overview.js';
import { JACOCO_XML } from './fixtures.js';
import { DASHBOARD_DIR, readJson, readProjectFile } from './helpers.js';

const policyConfig = readJson('config/policy-rules.json');
const policy = createPolicyEngine(policyConfig);
const runtime = { commit: '1a87d29', commitTime: '2026-12-03T09:52:21Z' };
const OLD = '2026-12-04T00:00:00Z';
const manifest = (extra = {}) => ({
  artifacts: ['jacoco-xml', 'checkstyle-xml'].map((id) => ({ id, available: true, url: `/${id}`, lastModified: '2026-12-11T16:31:00Z' })),
  testReports: { files: [{ name: 'TEST-com.example.OwnerTests.xml' }] },
  sources: { main: [{ className: 'com.example.Owner', lastModified: OLD }], test: [{ className: 'com.example.OwnerTests', lastModified: OLD }] },
  ...extra,
});
const jacoco = (text = JACOCO_XML, extra) => jacocoEvidence({ text, manifest: manifest(extra), runtime, reportUrl: '/jacoco' });
const states = (result) => result.findings.map((finding) => finding.state);
const tile = (result, label) => result.metrics.find((metric) => metric.label === label);

test('coverage is judged against the policy with at most Medium confidence', () => {
  const result = assessTestEffectiveness(jacoco(), policy);
  assert.deepEqual(result.findings.map((f) => [f.id, f.state, f.confidence.level]), [['coverage.branch', 'Needs Attention', 'Medium'], ['coverage.line', 'Good', 'Medium']]);
  assert.equal(tile(result, 'Branch coverage').value, '75.0%');
  assert.equal(tile(result, 'Branch coverage').tone, 'attention');
  assert.equal(tile(result, 'Lowest package').value, '73.3%');
});

test('coverage just below a threshold is not rounded up to a better state', () => {
  assert.equal(policy.evaluate('coverage.branch', { available: true, value: 79.96 }).state, 'Needs Attention');
  assert.equal(policy.evaluate('coverage.branch', { available: true, value: 80 }).state, 'Good');
});

test('complexity is judged by the most complex method', () => {
  const result = assessMaintainability(jacoco(), policy);
  assert.deepEqual(states(result), ['Needs Attention']);
  assert.equal(result.findings[0].value, '12 in OwnerController.find');
  assert.equal(tile(result, 'Methods above 10').value, '1');
  assert.equal(tile(result, 'Most complex class').value, '13');
});

test('JaCoCo evidence: missing, malformed, stale and partial runs never look healthy', () => {
  for (const assess of [assessTestEffectiveness, assessMaintainability]) {
    const missing = assess(jacoco(null), policy);
    assert.ok(states(missing).every((state) => state === 'Not Assessed'));
    assert.equal(missing.evidenceState, 'not-collected');
    assert.equal(assess(jacoco('<report>'), policy).evidenceState, 'incomplete');
    assert.deepEqual(missing.headlines, []);

    const changedTest = { sources: { main: [], test: [{ className: 'com.example.OwnerTests', lastModified: '2026-12-12T00:00:00Z' }] } };
    const stale = assess(jacoco(JACOCO_XML, changedTest), policy);
    assert.ok(states(stale).every((state) => state === 'Not Assessed'));
    assert.equal(stale.evidenceState, 'stale');
  }
  const partial = assessTestEffectiveness(jacoco(JACOCO_XML, { sources: { main: [{ className: 'com.example.New', lastModified: '2026-12-12T00:00:00Z' }], test: [] } }), policy);
  assert.equal(partial.evidenceState, 'incomplete');
  assert.ok(partial.caveats.some((caveat) => /New/.test(caveat)));
});

test('only the enforced Checkstyle ruleset is judged', () => {
  const input = {
    resultXml: '<checkstyle version="12"><file name="a"></file></checkstyle>',
    rulesetXml: '<module name="Checker"><module name="x.NoHttpCheck"/></module>',
    pomText: '', siteUrl: '/site', manifest: manifest(), runtime,
    siteHtml: 'results of Checkstyle 12.3.1 with sun_checks.xml ruleset. Summary Files Info Warnings Errors 44 0 0 428',
  };
  const clean = assessCodingStandards(input, policy);
  assert.deepEqual(states(clean), ['Good']);
  assert.equal(tile(clean, 'Generic violations').value, '428');
  assert.equal(tile(clean, 'Generic violations').observation, true);
  assert.equal(tile(clean, 'Formatting').value, 'Not Assessed');
  assert.deepEqual(states(assessCodingStandards({ ...input, resultXml: '<checkstyle version="12"><file name="a"><error/></file></checkstyle>' }, policy)), ['Needs Attention']);
  assert.deepEqual(states(assessCodingStandards({ ...input, rulesetXml: null }, policy)), ['Not Assessed'], 'unknown ruleset');
  assert.deepEqual(states(assessCodingStandards({ ...input, resultXml: '<checkstyle version="12"><file name="a">' }, policy)), ['Not Assessed'], 'truncated result');
  assert.deepEqual(states(assessCodingStandards({ ...input, resultXml: null, manifest: null }, policy)), ['Not Assessed'], 'no result');
});

test('health: DOWN is a risk, and only a reported UP is good', () => {
  const assess = (health) => assessReliability({ health, probes: {}, requests: null }, policy);
  assert.deepEqual(states(assess({ status: 'UP' })), ['Good']);
  assert.equal(assess({ status: 'UP' }).findings[0].confidence.level, 'Medium', 'hidden component details limit confidence');
  assert.deepEqual(states(assess({ status: 'OUT_OF_SERVICE' })), ['Poor']);
  assert.deepEqual(states(assess({ status: 'UNKNOWN' })), ['Not Assessed']);
  assert.deepEqual(states(assess(null)), ['Not Assessed']);
  // Actuator answers 503 when the application is down. That is evidence, not a missing endpoint.
  assert.deepEqual(interpretHealth({ ok: false, status: 503 }, null), { status: 'DOWN' });
  assert.equal(interpretHealth({ ok: false, status: 404 }, null), null);
});

test('lenses without a rule observe and never judge', () => {
  const results = [
    assessPerformance({ requests: null }), assessDatabase({}), assessArchitecture({}),
    assessDependencies({ inventory: null, manifest: null }), assessSecurity({ endpoints: null, inventory: null, manifest: null }),
    assessPerformance({ requests: { count: 2, mean: 0.0123, max: 1.5 }, heapUsed: { VALUE: 1048576 }, heapMax: { VALUE: -1 } }),
  ];
  for (const result of results) {
    assert.equal(result.findings, undefined);
    assert.equal(result.evidenceState, undefined);
    assert.ok(result.metrics.every((metric) => metric.observation || metric.value === 'Not Assessed'));
    assert.ok(result.metrics.every((metric) => metric.href && metric.learn));
  }
  assert.ok(results.slice(0, 4).every((result) => result.metrics.every((metric) => metric.value === 'n/a')), 'missing readings are not shown as zero');
  assert.equal(tile(results[5], 'Mean latency').value, '12 ms');
  assert.equal(tile(results[5], 'Heap in use').note, null, 'an unlimited heap has no maximum');
});

test('a metric that was not assessed is not counted as measured', () => {
  const metrics = ['5', '0', 'n/a', 'Not Assessed'].map((value) => ({ value }));
  assert.equal(LENS_MODULES.security.summary({ metrics }).measuredMetricCount, 2);
});

test('Actuator index entries are reduced to endpoints', () => {
  assert.deepEqual(endpointIds(new Set(['self', 'health', 'health-path', 'metrics', 'metrics-requiredMetricName', 'env', 'env-toMatch'])), ['env', 'health', 'metrics']);
});

test('architecture leaves out the dashboard and finds bean cycles', () => {
  const type = (name) => `org.springframework.samples.petclinic.${name}`;
  const bean = (name, dependencies = []) => ({ type: type(name), dependencies });
  const beans = { contexts: { app: { beans: {
    ownerController: bean('owner.OwnerController', ['ownerRepository']), ownerRepository: bean('owner.OwnerRepository', ['a']),
    a: bean('A', ['b']), b: bean('B', ['a']), engineeringEvidenceController: bean('engineering.EngineeringEvidenceController'), other: { type: 'org.other.OtherController', dependencies: [] },
  } } } };
  const route = (className) => ({ details: { handlerMethod: { className } } });
  const mappings = { contexts: { app: { mappings: { dispatcherServlets: { d: [route(type('owner.OwnerController')), route(type('owner.OwnerController')), route(type('engineering.EngineeringEvidenceController')), {}] } } } } };
  const structure = applicationStructure(beans, mappings);
  assert.deepEqual(structure.controllers, [{ name: 'OwnerController', repositories: ['OwnerRepository'], routes: 2 }]);
  assert.equal(structure.routes, 2);
  assert.deepEqual(structure.cycles, [['a', 'b', 'a']]);
});

const uiClient = {
  ui: async (path) => readJson(path),
  text: async () => ({ ok: false, status: 404, error: 'HTTP 404' }),
  artifact: async () => null,
  manifest: async () => null,
  runtime: async () => ({ endpoints: null, metricNames: null }),
};

test('all ten lenses are implemented, and without evidence none is healthy', async () => {
  assert.deepEqual(new Set(Object.keys(LENS_MODULES)), new Set(policyConfig.lenses.map((lens) => lens.id)));
  const model = await loadAssessment(uiClient, LENS_MODULES);
  for (const lens of model.lenses) {
    assert.equal(lens.error, null, lens.lens.id);
    assert.equal(lens.implemented, true);
    assert.equal(lens.assessed, false, lens.lens.id);
    assert.equal(lens.coverage.judged, 0);
    assert.ok(lens.gaps.length > 0, `${lens.lens.id} lists what is missing`);
  }
  assert.equal(model.findings.strengths.length + model.findings.risks.length, 0);
});

test('every judged signal exists, and every other signal stays visible as a gap', async () => {
  const model = await loadAssessment(uiClient, LENS_MODULES);
  for (const lens of policyConfig.lenses) {
    const ids = lens.evidence.map((signal) => signal.id);
    const judges = LENS_MODULES[lens.id].judges || [];
    assert.ok(judges.every((id) => ids.includes(id)), lens.id);
    const gaps = model.lenses.find((entry) => entry.lens.id === lens.id).gaps.map((gap) => gap.id);
    assert.ok(ids.filter((id) => !judges.includes(id)).every((id) => gaps.includes(id)), lens.id);
  }
});

test('the Overview takes its metrics from different lenses', () => {
  const lens = (id) => ({ assessed: true, implemented: true, headlines: [{ label: `${id}1` }, { label: `${id}2` }] });
  const model = { context: { config: { overview: { limits: { metrics: 4 } } } }, lenses: [lens('a'), lens('b')], gaps: [], findings: { risks: [], strengths: [] } };
  assert.deepEqual(selectOverview(model).metrics.slice(0, 3).map((metric) => metric.label), ['a1', 'b1', 'a2']);
});

test('every catalogue entry named by a lens exists', () => {
  const knowledge = createKnowledge(parseCatalogue(readProjectFile('docs/engineering/engineering-metrics-catalog.md')), readJson('knowledge/education.json'));
  const files = readdirSync(resolve(DASHBOARD_DIR, 'js/lenses'), { recursive: true }).filter((path) => path.endsWith('.js'));
  const keys = files.flatMap((path) => [...readFileSync(resolve(DASHBOARD_DIR, 'js/lenses', path), 'utf8').matchAll(/'(catalogue\.[^']+)'/g)].map((match) => match[1]));
  assert.ok(keys.length > 10);
  keys.forEach((key) => assert.ok(knowledge.has(key), key));
});
