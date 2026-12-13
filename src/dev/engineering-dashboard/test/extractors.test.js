import assert from 'node:assert/strict';
import { test } from 'node:test';

import { coverage, methodLabel, parseJacoco } from '../js/core/jacoco.js';
import { isApplicationUri, parseMetric, readApplicationRequests, readMetric, summariseRequests } from '../js/core/live-metrics.js';
import { parseInventory } from '../js/core/sbom.js';
import { JACOCO_XML } from './fixtures.js';

test('JaCoCo counters, packages and methods are read from the XML', () => {
  const report = parseJacoco(JACOCO_XML);
  assert.deepEqual(report.counters.BRANCH, { missed: 1, covered: 3, total: 4 });
  assert.equal(coverage(report.counters.LINE), 80);
  assert.deepEqual(report.packages.map((entry) => entry.name), ['com.example.owner', 'com.example.model']);
  assert.deepEqual(report.methods.map(methodLabel), ['OwnerController.constructor', 'OwnerController.find', 'Owner.getName']);
  assert.equal(report.methods[1].counters.COMPLEXITY.total, 12);
  assert.equal(report.startedAt, '2026-12-11T16:30:48.533Z');
  assert.equal(report.consistent, true);
});

test('a JaCoCo report that is truncated, empty or inconsistent is never trusted', () => {
  assert.throws(() => parseJacoco(JACOCO_XML.slice(0, -20)), /truncated|malformed/);
  assert.throws(() => parseJacoco(''), /empty/);
  assert.throws(() => parseJacoco('<html><body></body></html>'), /not a JaCoCo report/);
  assert.equal(parseJacoco(JACOCO_XML.replace('<counter type="LINE" missed="4" covered="16"/></report>', '<counter type="LINE" missed="0" covered="20"/></report>')).consistent, false);
});

test('coverage of nothing is unknown, not zero or complete', () => {
  assert.equal(coverage({ missed: 0, covered: 0, total: 0 }), null);
  assert.equal(coverage(undefined), null);
});

test('the SBOM inventory separates direct from transitive components', () => {
  const component = (name, version, licenses = [{ license: { id: 'MIT' } }]) => ({ 'bom-ref': name, group: 'g', name, version, licenses });
  const inventory = parseInventory(JSON.stringify({
    metadata: { component: { 'bom-ref': 'app' } },
    components: [component('a', '1.0'), component('b', '2.0-RC1', []), component('c', '3.0.0-M2'), component('d', '4.0-SNAPSHOT'), component('e', '1.0.RELEASE')],
    dependencies: [{ ref: 'app', dependsOn: ['a', 'b'] }, { ref: 'a', dependsOn: ['c'] }],
  }));
  assert.deepEqual([inventory.direct, inventory.transitive], [2, 3]);
  assert.deepEqual(inventory.preRelease.map((c) => c.id), ['g:b', 'g:c', 'g:d']);
  assert.deepEqual(inventory.unlicensed.map((c) => c.id), ['g:b']);
  assert.deepEqual(inventory.licences, [{ name: 'MIT', count: 4 }]);
  assert.equal(parseInventory('{"components":'), null);
  assert.equal(parseInventory(null), null);
  assert.equal(parseInventory(JSON.stringify({ components: [component('a', '1')] })).direct, null, 'without a root entry, direct dependencies are unknown');
});

test('a missing live metric is null, never zero', async () => {
  assert.equal(parseMetric(null), null);
  assert.equal(await readMetric({ text: async () => ({ ok: false, status: 404 }) }, 'x'), null);
  assert.equal(await readApplicationRequests({ text: async () => ({ ok: false, status: 404 }) }), null);
  const none = summariseRequests([]);
  assert.deepEqual([none.count, none.errorRate, none.mean, none.max], [0, null, null, null]);
});

test('request figures leave out the dashboard, Actuator and static files', async () => {
  assert.deepEqual(['/owners', '/', '/actuator/health', '/engineering-reports.html', '/engineering-reports/ui/**', '/**', '/webjars/**'].filter(isApplicationUri), ['/owners', '/']);
  const metric = (count, total, max, tags = []) => JSON.stringify({ measurements: [{ statistic: 'COUNT', value: count }, { statistic: 'TOTAL_TIME', value: total }, { statistic: 'MAX', value: max }], availableTags: tags });
  const answers = {
    '': metric(104, 9, 5, [{ tag: 'uri', values: ['/owners', '/oups', '/actuator/health'] }]),
    'tag=uri%3A%2Fowners': metric(3, 0.3, 0.2, [{ tag: 'outcome', values: ['SUCCESS'] }]),
    'tag=uri%3A%2Foups': metric(1, 0.1, 0.1, [{ tag: 'outcome', values: ['SERVER_ERROR'] }]),
    'tag=uri%3A%2Foups&tag=outcome%3ASERVER_ERROR': metric(1, 0.1, 0.1),
  };
  const requests = await readApplicationRequests({ text: async (url) => ({ ok: true, body: answers[url.split('?')[1] || ''] }) });
  assert.deepEqual([requests.count, requests.serverErrors, requests.errorRate, requests.max], [4, 1, 25, 0.2]);
  assert.ok(Math.abs(requests.mean - 0.1) < 1e-9);
});
