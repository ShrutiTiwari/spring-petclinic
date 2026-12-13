import assert from 'node:assert/strict';
import { test } from 'node:test';

import { availableEvaluators, createPolicyEngine, STATE } from '../js/core/policy-engine.js';
import { readJson } from './helpers.js';

const config = readJson('config/policy-rules.json');
const policy = createPolicyEngine(config);

test('every configured rule uses a known evaluator and cites the policy', () => {
  for (const [id, rule] of Object.entries(config.rules)) {
    assert.ok(availableEvaluators().includes(rule.evaluator), `${id} uses unknown evaluator ${rule.evaluator}`);
    assert.match(rule.policyRef, /^Policy §/, `${id} must cite a policy section`);
    assert.ok(rule.policyType, `${id} must declare a policy type (policy §4)`);
    assert.ok(policy.lens(rule.lens), `${id} refers to unknown lens ${rule.lens}`);
  }
});

test('lenses follow the default priority order of policy §2', () => {
  assert.deepEqual(config.lenses.map((lens) => lens.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('test execution: good, poor and never passing on missing evidence', () => {
  assert.equal(policy.evaluate('tests.execution', { available: true, executed: 10, failures: 0, errors: 0 }).state, STATE.GOOD);
  assert.equal(policy.evaluate('tests.execution', { available: true, executed: 10, failures: 1, errors: 0 }).state, STATE.POOR);
  assert.equal(policy.evaluate('tests.execution', { available: true, executed: 10, failures: 0, errors: 2 }).state, STATE.POOR);
  assert.equal(policy.evaluate('tests.execution', { available: false }).state, STATE.NOT_ASSESSED);
  assert.equal(policy.evaluate('tests.execution', { available: true, executed: 0 }).state, STATE.NOT_ASSESSED, 'an empty suite is not a pass');
});

test('skipped tests require investigation', () => {
  assert.equal(policy.evaluate('tests.skipped', { available: true, value: 0 }).state, STATE.GOOD);
  assert.equal(policy.evaluate('tests.skipped', { available: true, value: 2 }).state, STATE.ATTENTION);
  assert.equal(policy.evaluate('tests.skipped', { available: false }).state, STATE.NOT_ASSESSED);
});

test('external database: skipped or absent is never Good', () => {
  const base = { available: true, found: true, tests: 2, skipped: 0, failures: 0, errors: 0 };
  assert.equal(policy.evaluate('tests.externalDatabase', { ...base, executed: 2 }).state, STATE.GOOD);
  assert.equal(policy.evaluate('tests.externalDatabase', { ...base, executed: 0, skipped: 2 }).state, STATE.ATTENTION);
  assert.equal(policy.evaluate('tests.externalDatabase', { ...base, executed: 1, skipped: 1 }).state, STATE.ATTENTION);
  assert.equal(policy.evaluate('tests.externalDatabase', { ...base, executed: 2, failures: 1 }).state, STATE.POOR);
  assert.equal(policy.evaluate('tests.externalDatabase', { ...base, found: false, executed: 0 }).state, STATE.ATTENTION);
  assert.equal(policy.evaluate('tests.externalDatabase', { available: false }).state, STATE.NOT_ASSESSED);
});

test('threshold bands implement the coverage heuristic boundaries', () => {
  const state = (value) => policy.evaluate('coverage.branch', { available: true, value }).state;
  assert.equal(state(80), STATE.GOOD);
  assert.equal(state(79.9), STATE.ATTENTION);
  assert.equal(state(60), STATE.ATTENTION);
  assert.equal(state(59.9), STATE.POOR);
  assert.equal(policy.evaluate('coverage.branch', { available: false }).state, STATE.NOT_ASSESSED);
});

test('lower-is-better bands implement the complexity heuristic', () => {
  const state = (value) => policy.evaluate('complexity.method', { available: true, value }).state;
  assert.equal(state(10), STATE.GOOD);
  assert.equal(state(11), STATE.ATTENTION);
  assert.equal(state(20), STATE.ATTENTION);
  assert.equal(state(21), STATE.POOR);
});

test('rules are configurable without code changes', () => {
  const stricter = structuredClone(config);
  stricter.rules['coverage.branch'].parameters.bands[0].min = 90;
  const engine = createPolicyEngine(stricter);
  assert.equal(engine.evaluate('coverage.branch', { available: true, value: 85 }).state, STATE.ATTENTION);
});

test('confidence follows the evidence matrix and caps at Medium with contextual caveats', () => {
  assert.equal(policy.confidence('direct', 'current').level, 'High');
  assert.equal(policy.confidence('direct', 'stale').level, 'Low');
  assert.equal(policy.confidence('direct', 'partial').level, 'Medium');
  assert.equal(policy.confidence('direct', 'current', ['tests ran on another JDK']).level, 'Medium');
  assert.equal(policy.confidence('log-derived', 'current').level, 'Low');
  assert.equal(policy.confidence('missing', 'current').level, 'Insufficient');
});

const risk = (id, extra) => ({ id, state: 'Needs Attention', lens: 'coding-standards', impact: 'Medium', severity: 'Moderate', confidence: { level: 'High' }, actionability: 'High', ...extra });
const order = (...findings) => policy.rank(findings).map((finding) => finding.id);

test('ranking compares impact, severity, confidence and actionability before lens priority', () => {
  assert.deepEqual(order(risk('low', { impact: 'Low', severity: 'Critical' }), risk('high', { impact: 'High', severity: 'Minor' })), ['high', 'low']);
  assert.deepEqual(order(risk('moderate'), risk('major', { severity: 'Major' })), ['major', 'moderate']);
  assert.deepEqual(order(risk('unsure', { confidence: { level: 'Low' } }), risk('sure')), ['sure', 'unsure']);
  assert.deepEqual(order(risk('vague', { actionability: 'Low' }), risk('clear')), ['clear', 'vague']);
  assert.deepEqual(order(risk('coding'), risk('security', { lens: 'security' })), ['security', 'coding'], 'the lens breaks ties');
  assert.deepEqual(order(risk('correctness', { lens: 'functional-correctness' }), risk('coding-major', { severity: 'Major' })), ['coding-major', 'correctness'], 'the lens is not an override');
});

test('critical security, data integrity and availability risks come first', () => {
  const top = risk('top', { impact: 'High', severity: 'Major', lens: 'functional-correctness' });
  for (const riskClass of ['security', 'data-integrity', 'availability']) {
    assert.deepEqual(order(top, risk('critical', { impact: 'Low', severity: 'Critical', riskClass, confidence: { level: 'Low' } })), ['critical', 'top']);
  }
  assert.deepEqual(order(top, risk('major-security', { riskClass: 'security', severity: 'Major' })), ['top', 'major-security'], 'only critical severity takes precedence');
  assert.deepEqual(order(top, risk('resolved', { state: 'Good', riskClass: 'security', severity: 'Critical' })), ['top', 'resolved']);
});

test('risks, gaps and strengths never mix', () => {
  assert.deepEqual(order(risk('good', { state: 'Good', impact: 'High' }), risk('gap', { state: 'Not Assessed', impact: 'High' }), risk('risk', { impact: 'Low' })), ['risk', 'gap', 'good']);
});

test('every rule declares valid impact and actionability', () => {
  for (const [id, rule] of Object.entries(config.rules)) {
    assert.ok(config.ranking.impactOrder.includes(rule.impact), id);
    assert.ok(config.ranking.actionabilityOrder.includes(rule.actionability), id);
  }
});

test('stale evidence is never a current judgement, and unreliable evidence cannot pass', () => {
  const judged = (state) => ({ state, reason: 'observed' });
  assert.equal(policy.qualify(judged('Good'), { stale: true }).state, STATE.NOT_ASSESSED);
  assert.equal(policy.qualify(judged('Poor'), { stale: true }).state, STATE.NOT_ASSESSED);
  assert.equal(policy.qualify(judged('Good'), { unreliable: true }).state, STATE.NOT_ASSESSED);
  assert.equal(policy.qualify(judged('Poor'), { unreliable: true }).state, STATE.POOR);
  assert.equal(policy.qualify(judged('Good')).state, STATE.GOOD);
});

test('pareto count is ~20% of measured metrics with a minimum', () => {
  assert.equal(policy.paretoCount(10), 5);
  assert.equal(policy.paretoCount(40), 8);
});

test('unknown rules fail loudly', () => {
  assert.throws(() => policy.evaluate('no.such.rule', {}), /Unknown policy rule/);
});

test('rule priority orders findings that are otherwise equal', () => {
  const f = (id, ruleId, level = 'High') => risk(id, { state: 'Good', rule: { id: ruleId }, confidence: { level } });
  assert.deepEqual(order(f('skipped', 'tests.skipped'), f('db', 'tests.externalDatabase'), f('execution', 'tests.execution')), ['execution', 'db', 'skipped']);
  assert.deepEqual(order(f('execution', 'tests.execution', 'Medium'), f('skipped', 'tests.skipped')), ['skipped', 'execution'], 'confidence is compared first');
});
