# Engineering Health Dashboard (development only)

Served at `/engineering-reports.html`. It reads **existing** build reports and live Actuator
endpoints, and assesses them against `docs/engineering/engineering-assessment-policy.md`. It
never generates reports.

## Launch

From the project root (paths are resolved from the working directory):

```bash
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev -Dspring-boot.run.arguments=--server.address=127.0.0.1
# then open http://127.0.0.1:8080/engineering-reports.html
```

Keep `--server.address=127.0.0.1`. Without it the application listens on every network
interface, and Actuator has no loopback check of its own (finding M7).

Maven's own validate phase rewrites `target/checkstyle-result.xml` on every launch.

Without the `dev` profile, the page and its API do not exist (HTTP 404). With it, only
loopback clients are served (HTTP 403 otherwise). To run from another directory, add
`--petclinic.engineering.project-dir=/path/to/spring-petclinic`.

## Views

| Route | Shows |
|---|---|
| `#/overview` | Top risks, gaps, strengths and next steps, within the limits in `config/overview.json` |
| `#/findings?group=risks\|gaps\|strengths\|observations` | One ranked group |
| `#/findings/<id>` | The only full detail of a finding |
| `#/lenses`, `#/lenses/<lens>`, `#/lenses/<lens>/<topic>` | Implementation, evidence and health of every lens; one lens; one topic |
| `#/reports`, `#/metadata`, `#/learn/<key>` | Original reports, provenance, explanations |

## Structure

Data flows one way: evidence → extraction → assessment → model → views.

| Path | Purpose |
|---|---|
| `config/policy-rules.json` | Lenses, evidence signals, rules, evidence states, confidence and ranking. Keep it in step with the policy document. |
| `config/testing-lens.json` | Test classification, database matching and log patterns |
| `config/reports.json`, `config/overview.json` | Report registry; Overview limits |
| `knowledge/` | Explanations, and manual findings whose source references are checked on every load |
| `js/core/` | Extraction and judgement, pure apart from `evidence-client.js` (all fetching), `router.js` and `ui.js` (browser helpers). `assessment.js` builds the model, the single source of findings and gaps. |
| `js/lenses/<lens>/` | `assess.js` (pure) and `index.js` (reads evidence). The testing lens also has `extract.js`, `summary.js` and `topics/`. |
| `js/lenses/shared.js` | `defineLens()`: turns a reader and a pure assessment into a lens |
| `js/components/`, `js/views/`, `js/shell/` | Presentation. Views read the model and never calculate findings. |
| `test/` | `node --test "test/*.test.js"` (Node 20+, no dependencies) |

The Java side (`org.springframework.samples.petclinic.engineering`) serves allow-listed files
and a manifest. It does no parsing and no judgement.

## Three separate measures

The lens index shows implementation (does the dashboard read this lens?), evidence (what is
available, and how many signals can be judged?) and health (what do the judgements say?). A
lens can be implemented and still be Not Assessed.

## Adding a lens

1. Create `js/lenses/<lens>/assess.js` (pure) and `index.js`, using `defineLens()`. For topics
   or a custom summary, export the contract in `js/lenses/registry.js` directly.
2. Register it there. Navigation, Overview, Findings and breadcrumbs pick it up.
3. In `config/policy-rules.json`, list its evidence signals and any missing rules. Name the
   signals it judges in `judges`; the others stay listed as gaps.
4. If it needs a new file, add it to the allow-list in `EvidenceArtifacts.java`.

### What v0.1 needed

Every lens also needed its registration in `registry.js`.

| Lens | Own modules | Other changes |
|---|---|---|
| Test effectiveness | 2 | New `core/jacoco.js`, `lenses/jacoco-evidence.js` |
| Maintainability | 2 | None: reuses the JaCoCo modules |
| Coding standards | 2 | One policy rule. Reuses `core/checkstyle-provenance.js` |
| Dependency and build | 2 | New `core/sbom.js` |
| Security | 2 | None: reuses `core/sbom.js` |
| Reliability | 2 | New `core/live-metrics.js`, one policy rule, one evaluator in `core/policy-engine.js` |
| Performance | 2 | None: reuses `core/live-metrics.js` |
| Database | 2 | One evidence signal updated. Reuses `core/live-metrics.js` |
| Architecture | 2 | None: reuses `core/live-metrics.js` |

One-off groundwork, not repeated per lens: new `lenses/shared.js`; changes to
`core/assessment.js`, `core/findings.js`, `components/findings.js`, `components/metrics.js`,
`views/lenses.js`, `views/overview.js` and `lenses/testing/assess.js`. No lens changed
navigation, routing, CSS, Java code or the build. The Overview kept its size.
