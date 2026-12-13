import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { loadAssessment } from '../js/core/assessment.js';
import { lensEvidenceState, readEvidenceState, resolveSignals } from '../js/core/evidence-state.js';
import { selectOverview } from '../js/views/overview.js';
import { PROJECT_DIR, readJson, readProjectFile } from './helpers.js';

const policyConfig = readJson('config/policy-rules.json');
const FILES = { pom: 'pom.xml', 'docker-compose': 'docker-compose.yml', 'application-properties': 'src/main/resources/application.properties', 'metrics-catalogue': 'docs/engineering/engineering-metrics-catalog.md' };

/** A client backed by the repository's configuration and sources, with injectable evidence. */
function client({ manifest = { artifacts: [], testReports: { files: [] }, sources: { main: [], test: [] } }, missing = [], changed = {}, runtime = {} } = {}) {
  const read = (url) => {
    const source = /sources\/(\w+)\/(.+)$/.exec(url);
    const artifact = /artifacts\/(.+)$/.exec(url)?.[1];
    const path = source ? `src/${source[1]}/java/${decodeURIComponent(source[2]).replace(/\./g, '/')}.java` : FILES[artifact];
    if (!path || missing.some((part) => url.includes(part)) || !existsSync(resolve(PROJECT_DIR, path))) {
      return { ok: false, error: 'HTTP 404' };
    }
    const key = Object.keys(changed).find((part) => url.includes(part));
    return { ok: true, body: key ? changed[key] : readProjectFile(path) };
  };
  return {
    ui: async (path) => readJson(path),
    text: async (url) => read(url),
    artifact: async (id) => read(`/artifacts/${id}`).body ?? null,
    manifest: async () => manifest,
    runtime: async () => ({ endpoints: new Set(['health', 'beans']), metricNames: ['http.server.requests'], commitTime: '2026-12-03T09:52:21Z', ...runtime }),
  };
}

test('evidence states: each of the six can be told apart', () => {
  assert.equal(readEvidenceState({ available: true, freshness: 'current' }), 'assessed');
  assert.equal(readEvidenceState({ available: true, freshness: 'stale' }), 'stale');
  assert.equal(readEvidenceState({ available: true, freshness: 'current', unreadable: 1 }), 'incomplete');
  assert.equal(readEvidenceState({ available: false }), 'not-collected');
  const lens = { id: 'x', evidence: [
    { id: 'ready', source: { artifact: 'a' }, rule: 'policy' }, { id: 'old', source: { artifact: 'b' }, rule: 'policy' },
    { id: 'absent', source: { artifact: 'c' }, rule: 'policy' }, { id: 'unjudged', source: { endpoint: 'beans' }, rule: 'none' }, { id: 'never', source: null },
  ] };
  const manifest = { artifacts: [{ id: 'a', available: true, lastModified: '2026-02-01T00:00:00Z' }, { id: 'b', available: true, lastModified: '2025-01-01T00:00:00Z' }, { id: 'c', available: false, candidates: ['target/c.xml'] }] };
  const signals = resolveSignals(lens, manifest, { endpoints: new Set(['beans']), commitTime: '2026-01-01T00:00:00Z' });
  assert.deepEqual(signals.map((s) => s.evidenceState), ['available-not-assessed', 'stale', 'not-collected', 'no-rule', 'not-collected']);
  assert.deepEqual(new Set(Object.keys(policyConfig.evidenceStates.states)), new Set(policyConfig.evidenceStates.order));
});

test('an SBOM never counts as security evidence', () => {
  const security = policyConfig.lenses.find((lens) => lens.id === 'security');
  const manifest = { artifacts: [{ id: 'sbom-json', available: true, lastModified: '2026-12-11T00:00:00Z' }] };
  assert.equal(lensEvidenceState(resolveSignals(security, manifest, { endpoints: new Set(['sbom']) })), 'not-collected');
});

test('manual and automated findings share one ranking and keep their type', async () => {
  const model = await loadAssessment(client(), { 'coding-standards': fakeLens('coding-standards', [{ id: 'auto', impact: 'High', severity: 'Moderate' }]) });
  assert.deepEqual(model.findings.risks.map((f) => [f.id, f.type]), [['M7', 'manual'], ['M6', 'manual'], ['auto', 'automated'], ['M3', 'manual'], ['M5', 'manual'], ['M4', 'manual']]);
  assert.deepEqual(model.findings.observations.map((f) => f.id), ['M1', 'M2']);
});

test('a manual risk becomes a gap when its cited code changes or cannot be read', async () => {
  const changed = await loadAssessment(client({ changed: { 'application-properties': 'management.endpoints.web.exposure.include=health' } }), {});
  assert.ok(!changed.findings.risks.some((f) => f.id === 'M7'));
  assert.equal(changed.gaps.find((g) => g.id === 'M7').evidenceState, 'stale');
  const unreadable = await loadAssessment(client({ missing: ['application-properties'] }), {});
  assert.equal(unreadable.gaps.find((g) => g.id === 'M7').evidenceState, 'incomplete');
});

test('with no manifest and no runtime, everything degrades to gaps', async () => {
  const model = await loadAssessment(client({ manifest: null, runtime: { endpoints: null, metricNames: null } }), {});
  assert.equal(model.findings.strengths.length, 0);
  assert.ok(model.lenses.filter((l) => l.signals.length).every((l) => l.evidenceState === 'not-collected'));
  assert.equal(model.notices.length, 2);
});

test('a lens that throws is reported as a gap and does not affect others', async () => {
  const model = await loadAssessment(client(), { security: { collect: async () => { throw new Error('boom'); } } });
  assert.equal(model.gaps[0].reason, 'boom');
  assert.equal(model.lenses.length, 10);
});

function fakeLens(id, findings) {
  return {
    collect: async () => ({}),
    summary: () => ({
      evidenceState: 'assessed', measuredMetricCount: 10, gaps: [],
      headlines: [{ label: `${id} a`, value: '1', href: '#' }, { label: `${id} b`, value: '2', href: '#' }],
      findings: findings.map((f) => ({ type: 'automated', lens: id, title: f.id, state: 'Needs Attention', severity: 'Major', actionability: 'High', confidence: { level: 'High' }, investigate: ['look'], ...f })),
    }),
  };
}

test('the Overview stays the same size when all ten lenses are implemented', async () => {
  const size = (overview) => Object.fromEntries(['metrics', 'risks', 'strengths', 'gaps', 'investigations'].map((key) => [key, overview[key].length]));
  const modules = Object.fromEntries(policyConfig.lenses.map(({ id }) => [id, fakeLens(id, Array.from({ length: 5 }, (_, i) => ({ id: `${id}-${i}`, state: i % 2 ? 'Good' : 'Poor', impact: 'High' })))]));
  const full = selectOverview(await loadAssessment(client(), modules));
  const { limits } = readJson('config/overview.json');
  for (const [key, length] of Object.entries(size(full))) {
    assert.ok(length <= limits[key], `${key}: ${length} > ${limits[key]}`);
  }
  assert.equal(full.metrics.at(-1).value, '10 / 10');
});

test('evidence that is merely not assessed yet is not shown as an Overview gap', async () => {
  const manifest = { artifacts: [{ id: 'jacoco-xml', available: true, lastModified: '2026-12-11T00:00:00Z' }], testReports: { files: [] }, sources: { main: [], test: [] } };
  const model = await loadAssessment(client({ manifest }), {});
  assert.equal(model.lenses.find((l) => l.lens.id === 'test-effectiveness').evidenceState, 'available-not-assessed');
  assert.ok(selectOverview(model).gaps.every((gap) => !['available-not-assessed', 'no-rule'].includes(gap.evidenceState)));
});

test('a lens whose evidence supports no judgement does not count as assessed', async () => {
  const model = await loadAssessment(client(), { security: fakeLens('security', [{ id: 'x', state: 'Not Assessed', impact: 'High' }]) });
  assert.equal(selectOverview(model).metrics.at(-1).value, '0 / 10');
});
