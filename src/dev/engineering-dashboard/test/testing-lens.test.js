import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createPolicyEngine } from '../js/core/policy-engine.js';
import { assessTesting } from '../js/lenses/testing/assess.js';
import { classifyMethods, classifyTestClass, infrastructureTag, parseComposeServices, scanSource } from '../js/lenses/testing/classify.js';
import { summary as lensSummary } from '../js/lenses/testing/index.js';
import { parseLogEvents, slowestClasses, summariseSuites } from '../js/lenses/testing/extract.js';
import { readJson, readProjectFile, suite } from './helpers.js';

const testingConfig = readJson('config/testing-lens.json');
const policy = createPolicyEngine(readJson('config/policy-rules.json'));

const MYSQL_SOURCE = `
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("mysql")
@Testcontainers(disabledWithoutDocker = true)
class MySqlIntegrationTests {
	@ServiceConnection
	@Container
	static MySQLContainer container = new MySQLContainer(DockerImageName.parse("mysql:26.10"));

	@Test
	void findAll() {
		vets.findAll();
	}

	@Test
	void ownerDetails() {
		RestClient restClient = RestClient.builder().baseUrl("http://localhost:" + port).build();
		restClient.get().uri("/owners/1").retrieve();
	}
}`;

const POSTGRES_SOURCE = `
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = { "spring.docker.compose.skip.in-tests=false", //
		"spring.docker.compose.start.arguments=--force-recreate,--renew-anon-volumes,postgres" })
@ActiveProfiles("postgres")
public class PostgresIntegrationTests {
	@BeforeAll
	static void available() {
		assumeTrue(DockerClientFactory.instance().isDockerAvailable(), "Docker not available");
	}

	@Test
	void ownerDetails() {
		RestClient restClient = RestClient.builder().build();
	}
}`;

const WEB_SOURCE = '@WebMvcTest(OwnerController.class)\nclass OwnerControllerTests {}';
const UNIT_SOURCE = 'class VetTests {\n\t@Test\n\tvoid x() {}\n}';
const SLICE_SOURCE = '@DataJpaTest\n@AutoConfigureTestDatabase(replace = Replace.NONE)\nclass ClinicServiceTests {}';
const FULL_SOURCE = '@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)\npublic class PetClinicIntegrationTests {}';

const COMPOSE = `services:
  mysql:
    image: mysql:26.10
    ports:
      - "3306:3306"
  postgres:
    image: postgres:19.0
`;

const classify = (source) => classifyTestClass(scanSource(source, testingConfig), testingConfig.classification);

// Style says how a test runs; needing Docker is a separate tag (config/testing-lens.json).
test('classification rules are explicit and ordered', () => {
  assert.equal(classify(MYSQL_SOURCE).style, 'real-http');
  assert.equal(classify(POSTGRES_SOURCE).style, 'real-http');
  assert.equal(classify(FULL_SOURCE).style, 'full-context', 'a real port without an HTTP client is not real HTTP');
  assert.equal(classify(SLICE_SOURCE).style, 'persistence');
  assert.equal(classify(WEB_SOURCE).style, 'web-slice');
  assert.equal(classify(UNIT_SOURCE).category, 'unit');
  assert.equal(classifyTestClass(scanSource(null, testingConfig), testingConfig.classification).category, 'unclassified');
});

test('needing Docker is tagged independently of the style', () => {
  const tag = (source) => infrastructureTag(scanSource(source, testingConfig), testingConfig.classification)?.id ?? null;
  assert.equal(tag(MYSQL_SOURCE), 'docker');
  assert.equal(tag(POSTGRES_SOURCE), 'docker');
  assert.equal(tag(FULL_SOURCE), null);
});

test('in a real-HTTP class, only methods that send requests count as real HTTP', () => {
  const scan = scanSource(MYSQL_SOURCE, testingConfig);
  const methods = classifyMethods(scan, classify(MYSQL_SOURCE), ['findAll', 'ownerDetails'], testingConfig.classification);
  assert.equal(methods.get('findAll').style, 'full-context');
  assert.equal(methods.get('ownerDetails').style, 'real-http');
});

test('the real integration test classes are classified as intended', () => {
  const real = (name) => scanSource(readProjectFile(`src/test/java/org/springframework/samples/petclinic/${name}.java`), testingConfig);
  for (const [name, style, docker] of [
    ['MySqlIntegrationTests', 'real-http', true], ['PostgresIntegrationTests', 'real-http', true],
    ['PetClinicIntegrationTests', 'real-http', false], ['service/ClinicServiceTests', 'persistence', false],
    ['owner/OwnerControllerTests', 'web-slice', false], ['owner/PetValidatorTests', 'pure-unit', false],
  ]) {
    assert.equal(classifyTestClass(real(name), testingConfig.classification).style, style, name);
    assert.equal(Boolean(infrastructureTag(real(name), testingConfig.classification)), docker, name);
  }
});

test('source scan finds profiles, images, provisioning and Docker skip conditions with lines', () => {
  const mysql = scanSource(MYSQL_SOURCE, testingConfig);
  assert.deepEqual(mysql.activeProfiles, ['mysql']);
  assert.deepEqual(mysql.imageDeclarations.map((d) => d.image), ['mysql:26.10']);
  assert.deepEqual(mysql.provisioning.map((p) => p.id), ['testcontainers']);
  assert.deepEqual(mysql.skipConditions.map((s) => [s.id, s.line]), [['disabled-without-docker', 4]]);

  const postgres = scanSource(POSTGRES_SOURCE, testingConfig);
  assert.deepEqual(postgres.provisioning.map((p) => p.id), ['docker-compose']);
  assert.deepEqual(postgres.composeServices[0].services, ['postgres']);
  assert.deepEqual(postgres.skipConditions.map((s) => s.id), ['assume-docker-available']);
});

test('compose parser reads service images and lines', () => {
  assert.deepEqual(parseComposeServices(COMPOSE).map((s) => [s.name, s.image, s.imageLine]), [['mysql', 'mysql:26.10', 3], ['postgres', 'postgres:19.0', 7]]);
  assert.deepEqual(parseComposeServices(null), []);
});

test('summary uses Surefire counting and cross-checks per-test results', () => {
  const summary = summariseSuites([
    suite('a.A', [{ name: 'x', status: 'passed', time: 0.5 }, { name: 'y', status: 'failed', time: 0.1 }]),
    suite('b.B', [{ name: 'z', status: 'skipped', time: 0 }], { time: 3 }),
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.passed, 1);
  assert.equal(summary.executed, 2);
  assert.equal(summary.passRate, 50);
  assert.equal(summary.countsConsistent, true);
  assert.equal(summary.suiteTime, 3.6);
  assert.ok(Math.abs(summary.fixtureOverhead - 3) < 1e-9);
});

test('slowest classes include fixture overhead', () => {
  const [first] = slowestClasses([suite('a.Fast', [{ name: 'x', status: 'passed', time: 0.1 }]), suite('b.Slow', [{ name: 'y', status: 'passed', time: 0.2 }], { time: 30 })], 1);
  assert.equal(first.simpleName, 'Slow');
  assert.ok(Math.abs(first.overhead - 29.8) < 1e-9);
});

test('log parsing extracts container, compose and context timings', () => {
  const log = [
    '2026-12-11T16:30:51.658Z  INFO 1 --- [main] org.testcontainers.DockerClientFactory   : Testcontainers version: 2.0.5',
    'Server Version: 28.4.0',
    '2026-12-11T16:31:37.009Z  INFO 1 --- [main] tc.mysql:26.10 : Creating container for image: mysql:26.10',
    '2026-12-11T16:31:42.701Z  INFO 1 --- [main] tc.mysql:26.10 : Container mysql:26.10 started in PT5.691552S',
    '2026-12-11T16:31:09.403Z  INFO 1 --- [utReader-stderr] o.s.boot.docker.compose.core.DockerCli   :  Container spring-petclinic-postgres-1  Creating',
    '2026-12-11T16:31:09.753Z  INFO 1 --- [utReader-stderr] o.s.boot.docker.compose.core.DockerCli   :  Container spring-petclinic-postgres-1  Started',
    '2026-12-11T16:31:10.256Z  INFO 1 --- [utReader-stderr] o.s.boot.docker.compose.core.DockerCli   :  Container spring-petclinic-postgres-1  Healthy',
    '2026-12-11T16:31:49.095Z  INFO 1 --- [main] o.s.s.p.PetClinicIntegrationTests        : Started PetClinicIntegrationTests in 0.216 seconds (process running for 59)',
  ].join('\n');
  const events = parseLogEvents(log, testingConfig.logPatterns);
  assert.equal(events.testcontainersVersion, '2.0.5');
  assert.equal(events.dockerServerVersion, '28.4.0');
  assert.deepEqual(events.imagesCreated, ['mysql:26.10']);
  assert.deepEqual(events.containerStarts, [{ image: 'mysql:26.10', seconds: 5.691552 }]);
  assert.equal(events.composeContainers[0].to, 'Healthy');
  assert.ok(Math.abs(events.composeContainers[0].seconds - 0.853) < 1e-9);
  assert.deepEqual(events.springContexts, [{ className: 'PetClinicIntegrationTests', seconds: 0.216 }]);
});

const at = (className, lastModified = '2026-12-10T00:00:00Z') => ({ className, lastModified });
const inventory = (suites) => ({ main: [at('p.Vet')], test: suites.map((s) => at(s.name)) });

function assessFixture({ suites, sources, runtime = {}, pom = '<project/>', sourceFiles = inventory(suites), unreadable = [] }) {
  return assessTesting({
    sourceFiles,
    unreadable,
    suites,
    sources: new Map(Object.entries(sources)),
    composeText: COMPOSE,
    pomText: pom,
    runtime: { commit: '1a87d29', commitTime: '2026-12-03T09:52:21Z', javaTarget: '17', metricNames: [], ...runtime },
    testReports: { directory: 'target/surefire-reports', files: suites.map((s) => ({ name: s.file })) },
    config: testingConfig,
    policy,
    links: { surefireHtml: '/engineering-reports/reports/surefire.html' },
    parseCompose: parseComposeServices,
  });
}

const PASSING = () => [
  suite('p.MySqlIntegrationTests', [{ name: 'findAll', status: 'passed', time: 0.01 }]),
  suite('p.PostgresIntegrationTests', [{ name: 'findAll', status: 'passed', time: 0.01 }]),
  suite('p.VetTests', [{ name: 'x', status: 'passed', time: 0.01 }]),
];
const SOURCES = { 'p.MySqlIntegrationTests': MYSQL_SOURCE, 'p.PostgresIntegrationTests': POSTGRES_SOURCE, 'p.VetTests': UNIT_SOURCE };

test('all passing on the target JDK and current commit is Good with High confidence', () => {
  const result = assessFixture({ suites: PASSING(), sources: SOURCES });
  const execution = result.findings.find((f) => f.id === 'tests.execution');
  assert.equal(execution.state, 'Good');
  assert.equal(execution.confidence.level, 'High');
  assert.equal(result.freshness.verdict, 'current');
  assert.deepEqual(result.databases.map((d) => [d.id, d.assessment.state, d.declaredImages.map((i) => i.image).join()]), [['mysql', 'Good', 'mysql:26.10'], ['postgres', 'Good', 'postgres:19.0']]);
  assert.equal(result.classification.byCategory.integration.classes, 2);
  assert.equal(result.classification.byCategory.unit.classes, 1);
});

test('tests on a different JDK than the build target cap confidence at Medium', () => {
  const suites = PASSING().map((s) => ({ ...s, properties: { ...s.properties, javaVersion: '26.0.2', javaSpecification: '26' } }));
  const execution = assessFixture({ suites, sources: SOURCES }).findings.find((f) => f.id === 'tests.execution');
  assert.equal(execution.state, 'Good');
  assert.equal(execution.confidence.level, 'Medium');
});

test('Docker-skipped database tests are flagged, not passed', () => {
  const suites = PASSING();
  suites[0] = suite('p.MySqlIntegrationTests', [{ name: 'findAll', status: 'skipped', time: 0 }]);
  const result = assessFixture({ suites, sources: SOURCES });
  assert.equal(result.findings.find((f) => f.id === 'tests.skipped').state, 'Needs Attention');
  assert.equal(result.databases.find((d) => d.id === 'mysql').assessment.state, 'Needs Attention');
  assert.equal(result.findings.find((f) => f.id === 'tests.execution').state, 'Good');
});

test('failures are Poor', () => {
  const suites = PASSING();
  suites[2] = suite('p.VetTests', [{ name: 'x', status: 'failed', time: 0.01, message: 'expected 1' }]);
  assert.equal(assessFixture({ suites, sources: SOURCES }).findings.find((f) => f.id === 'tests.execution').state, 'Poor');
});

test('no reports means Not Assessed with Insufficient confidence, not a pass', () => {
  const result = assessFixture({ suites: [], sources: {} });
  const execution = result.findings.find((f) => f.id === 'tests.execution');
  assert.equal(result.available, false);
  assert.equal(execution.state, 'Not Assessed');
  assert.equal(execution.confidence.level, 'Insufficient');
});

test('reports from another commit are stale and not a current judgement', () => {
  const result = assessFixture({ suites: PASSING(), sources: SOURCES, runtime: { commit: 'ffffffff' } });
  assert.equal(result.freshness.verdict, 'stale');
  assert.equal(result.evidenceState, 'stale');
  const execution = result.findings.find((f) => f.id === 'tests.execution');
  assert.equal(execution.state, 'Not Assessed', 'policy §3: stale evidence is not a current judgement');
  assert.equal(execution.confidence.level, 'Insufficient');
  assert.match(execution.stateReason, /All 3 executed tests passed/, 'the old observation stays visible');
});

test('missing metrics are reported with evidence, never with invented values', () => {
  const result = assessFixture({ suites: PASSING(), sources: SOURCES });
  const byKey = new Map(result.missing.map((m) => [m.key, m]));
  assert.equal(byKey.get('metrics.tests.mutationScore').status, 'Not measurable');
  assert.equal(byKey.get('metrics.tests.flakyRate').status, 'Not measurable');
  assert.equal(byKey.get('metrics.tests.cacheEffectiveness').status, 'Not measurable');
  assert.equal(byKey.get('metrics.tests.sqlStatements').status, 'Not measurable');
  assert.equal(byKey.get('metrics.tests.containerStartup').status, 'Not measurable');
});

test('code added after the run makes the evidence incomplete and caps confidence, but keeps the covered result', () => {
  const suites = PASSING();
  const sourceFiles = inventory(suites);
  sourceFiles.main.push(at('p.NewController', '2026-12-12T00:00:00Z'));
  sourceFiles.test.push(at('p.NewControllerTests', '2026-12-12T00:00:00Z'), at('p.MysqlTestApplication'));
  const result = assessFixture({ suites, sources: SOURCES, sourceFiles });
  assert.equal(result.freshness.verdict, 'partial');
  assert.equal(result.evidenceState, 'incomplete');
  assert.match(result.freshness.reasons[0], /^1 of 4 test classes .*NewControllerTests/, 'test support code is not a missed test');
  const execution = result.findings.find((f) => f.id === 'tests.execution');
  assert.equal(execution.state, 'Good');
  assert.equal(execution.confidence.level, 'Medium');
});

test('an executed test class edited after the run makes its result stale', () => {
  const suites = PASSING();
  const sourceFiles = inventory(suites);
  sourceFiles.test[2].lastModified = '2026-12-12T00:00:00Z';
  assert.equal(assessFixture({ suites, sources: SOURCES, sourceFiles }).freshness.verdict, 'stale');
});

test('without a source inventory, uncommitted changes cannot be ruled out', () => {
  const result = assessFixture({ suites: PASSING(), sources: SOURCES, sourceFiles: null });
  assert.equal(result.freshness.verdict, 'unknown');
  assert.equal(result.findings.find((f) => f.id === 'tests.execution').confidence.level, 'Medium');
});

test('an unreadable report prevents a pass and is never read as an absent database test', () => {
  const result = assessFixture({ suites: PASSING().slice(1), sources: SOURCES, unreadable: ['TEST-p.MySqlIntegrationTests.xml is not valid XML'] });
  assert.equal(result.evidenceState, 'incomplete');
  assert.equal(result.findings.find((f) => f.id === 'tests.execution').state, 'Not Assessed');
  assert.equal(result.databases.find((d) => d.id === 'mysql').assessment.state, 'Not Assessed');
});

test('a failure in the readable part still counts when another report is unreadable', () => {
  const suites = [suite('p.VetTests', [{ name: 'x', status: 'failed', time: 0 }])];
  const result = assessFixture({ suites, sources: SOURCES, unreadable: ['TEST-p.Other.xml is not valid XML'] });
  assert.equal(result.findings.find((f) => f.id === 'tests.execution').state, 'Poor');
});

test('only unreadable reports: incomplete evidence, not missing evidence', () => {
  assert.equal(assessFixture({ suites: [], sources: {}, unreadable: ['bad'] }).evidenceState, 'incomplete');
  assert.equal(assessFixture({ suites: [], sources: {} }).evidenceState, 'not-collected');
});

test('style counts add up to the number of tests', () => {
  const result = assessFixture({ suites: PASSING(), sources: SOURCES });
  assert.equal(result.classification.byStyle.reduce((sum, style) => sum + style.tests, 0), result.summary.total);
});

test('headlines carry a warning when the evidence is stale or unreadable', () => {
  const notes = (options) => lensSummary(assessFixture({ suites: PASSING(), sources: SOURCES, ...options })).headlines.map((h) => [h.note, h.tone]);
  assert.equal(notes({})[0][0], '100.0%');
  assert.ok(notes({ runtime: { commit: 'ffffffff' } }).every(([note, tone]) => /stale/.test(note) && tone === 'attention'));
  assert.ok(notes({ unreadable: ['bad'] }).every(([note, tone]) => /unreadable/.test(note) && tone === 'attention'));
});
