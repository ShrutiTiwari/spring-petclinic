# Engineering Health Dashboard — Product Specification

## 1. Objective

Create an opinionated Engineering Health Dashboard within Spring PetClinic that helps developers understand, evaluate and improve application engineering quality.

The dashboard should behave like an experienced senior engineer reviewing an unfamiliar application.

It must answer:

- What are the most important engineering signals?
- Is the application well engineered?
- What evidence supports that judgement?
- What are the biggest risks?
- What should I investigate first?
- What can I learn from each metric?

The primary purpose is engineering exploration, education and evidence-based assessment.

## 2. Delivery Strategy — Breadth First, Depth Later

Complete a usable first cut covering all ten engineering lenses before deepening any of them. Finishing the first cut takes priority over the depth of any single lens.

Where another section of this specification describes a fuller capability, this section decides how much of it the first cut needs.

### First-Cut Scope

Lens names and order follow section 2 of the assessment policy.

| Engineering lens | Initial evidence sources |
|---|---|
| Functional correctness | Surefire, including the Testcontainers and Docker Compose test results it records |
| Security | Configuration review; CycloneDX SBOM as inventory only |
| Test effectiveness | JaCoCo coverage |
| Maintainability | JaCoCo complexity |
| Software architecture | Spring beans, request mappings |
| Reliability | Actuator health, HTTP error metrics |
| Performance | Micrometer HTTP metrics, JVM metrics |
| Database engineering | HikariCP metrics; Hibernate statistics only if already exposed |
| Dependency and build health | CycloneDX SBOM, Maven dependency reports |
| Coding standards | Enforced Checkstyle result, generic Checkstyle report, Spring JavaFormat |

Checkstyle is assessed once, under Coding standards. Maintainability may link to it but must not judge it again.

### Requirements per Lens

- Present three to five decision-relevant metrics where evidence permits. Do not add weak metrics to reach three.
- Extract actual measurements from existing reports and runtime endpoints.
- Apply the assessment policy. Where it defines no applicable rule, show the measurement as an observation without a judgement.
- Identify significant strengths, risks and evidence gaps.
- Include a visualisation only where it shows something the figures alone do not.
- Provide a concise explanation and a direct evidence link for each metric.
- Reuse the existing dashboard components and assessment infrastructure.

Dedicated investigation topic views are optional for lenses added in the first cut. Existing topic views are retained.

### Three Separate Measures

Report these separately. Never derive one from another.

| Measure | Question | Expressed as |
|---|---|---|
| Implementation completeness | Does the dashboard read and present this lens's available evidence? | Implemented or not implemented, per lens |
| Evidence completeness | Does the evidence needed for a judgement exist, and is it current and readable? | Evidence states (policy section 3) |
| Engineering health | What does the evidence say about the application? | Assessment states (policy section 3) |

A lens is implemented when its available evidence is extracted, presented and assessed wherever a rule applies, and its missing evidence is listed. It can therefore be implemented while its health remains Not Assessed.

An implemented lens is not a healthy lens, and missing evidence is neither a pass nor an implementation defect.

### First-Cut Definition of Done

The first cut is done when all of the following are true:

1. All ten lenses are implemented, as defined above, and navigable.
2. Every displayed value matches its source report or endpoint.
3. Every applicable policy rule is evaluated, and every metric without sufficient evidence or an applicable rule is marked as such.
4. Implementation completeness, evidence completeness and engineering health are shown as separate measures.
5. The acceptance criteria in section 7 are met.
6. Existing functionality passes regression validation, and the baseline reports are unchanged (section 6).
7. The new and modified modules needed for each lens are recorded, as evidence of extensibility.
8. Deferred work is recorded in the enhancement backlog.

Done does not require every lens to be judged, any lens to be healthy, or any missing evidence to be collected.

Do not delay the first cut to collect missing evidence, introduce tools, investigate further, expand educational content or refine visuals. Record these opportunities in `docs/specs/engineering-health-dashboard-backlog.md` instead.

### Subsequent Phases

1. Deepen individual engineering investigations and educational content.
2. Introduce additional measurement tools, including PIT, ArchUnit and vulnerability scanning.
3. Conduct controlled engineering experiments.
4. Establish historical metric comparisons.
5. Evaluate AI-assisted development with and without reusable engineering skills.

## 3. Supporting Documents

Use the following documents as the source of truth:

- `docs/engineering/engineering-metrics-catalog.md` — metric definitions, importance, sources, calculations and limitations.
- `docs/engineering/engineering-assessment-policy.md` — engineering priorities, thresholds, judgement rules and confidence levels.

Do not duplicate metric definitions or assessment policies in this specification.

## 4. User Interface

Create a dashboard with a single HTML entry point and multiple focused views, accessible at:

`/engineering-reports.html`

Apply the engineering-dashboard-design skill. Progressive disclosure is the primary UX principle.

### Progressive Disclosure

Reveal detail only when it becomes relevant to the user's objective:

| Level | Purpose | Provided by |
|---|---|---|
| Awareness | Overall health, critical risks and assessment gaps | Overview |
| Understanding | Summaries, visualisations and interpretation for one lens | Engineering lens views |
| Investigation | Ranked findings, breakdowns and comparisons | Findings and investigation topic views |
| Evidence | Finding details, original reports and provenance | Finding details, Report Library and Assessment Metadata |
| Learning | Explanations of reports and metrics | Educational Information |

### Layout and Navigation

- Provide persistent, compact left-hand navigation to all top-level views and engineering lenses.
- Selecting a view replaces the main content. It does not extend the page or scroll to a section.
- Render only the selected view's content.
- Use hash-based routing. Every view, engineering lens, investigation topic and finding has its own deep link.
- Preserve browser back and forward navigation.
- Provide breadcrumbs in views below the top level.
- Collapse secondary detail by default.
- Show each finding's full detail in one place and link to it from other views.
- Use the available width without horizontal clipping.
- Keep the design clean, compact and professional.
- Prioritise engineering insight over decorative elements.

### Overview

The Overview is the default view. It should be understandable within 30 seconds, and must stay the same size as lenses are added.

Provide a concise assessment of:

- Engineering strengths.
- Significant risks.
- Most important findings.
- Missing evidence.
- Recommended next investigations.

Show a small number of decision-relevant metrics, drawn from different lenses. Link each item to its supporting view instead of repeating its detail.

Do not produce an arbitrary numerical quality score.

### Engineering Lens and Investigation Topic Views

Provide a dedicated view for each engineering lens in the assessment policy, showing its summary, key metrics, findings and missing evidence.

Provide dedicated investigation topic views where a lens has detail that would overload its summary.

A lens without sufficient evidence must state that it is Not Assessed and link to any related reports.

### Ranked Engineering Findings

Provide a dedicated findings view. Display engineering findings in priority order, following the assessment policy.

Apply the Pareto principle: surface the approximately 20% of available metrics that provide the greatest engineering insight. Keep the remaining findings accessible.

Lists show a compact summary of each finding. Each finding's detail view must display:

- Engineering lens.
- Metric name.
- Observed value.
- Assessment status.
- Evidence supporting the judgement.
- Threshold or rule applied.
- Confidence level.
- Recommended investigation.
- Link to the original report.

### Report Library

Provide a dedicated Report Library, reachable directly from the left-hand navigation, with direct links to all available reports.

Include:

- JaCoCo
- Surefire
- Checkstyle
- Spring JavaFormat validation information
- Maven Site
- Dependency reports
- CycloneDX SBOM
- Spring Boot Actuator
- JVM metrics
- HTTP metrics
- Database connection metrics
- Thread dump
- Spring beans
- Request mappings
- Auto-configuration conditions
- Caches
- Configuration properties

Open detailed reports in new browser tabs.

Clearly distinguish available reports, unavailable reports and tools that do not produce HTML reports.

Also provide contextual links to the relevant original reports from engineering lenses, investigation topics and findings.

### Educational Information

Provide a small information icon beside each report and metric.

Clicking or hovering over the icon should show a concise definition and a link to its explanation.

In the first cut, an explanation covers:

- What the report or metric measures.
- Why it matters.
- How it is calculated, where the catalogue defines a calculation.
- Its main limitations.

Take these from the engineering metrics catalogue. Do not write additional educational content where the catalogue already covers a metric.

Existing fuller explanations are retained but not extended. Interpretation guidance, common mistakes, the engineering decisions a metric informs, and tutorials belong to a subsequent phase.

### Assessment Metadata

Provide a dedicated metadata view. Display, where available:

- Application version.
- Git commit SHA.
- Report generation timestamp.
- Assessment timestamp.
- Java version.
- Tool versions.
- Report freshness.
- Missing data sources.

## 5. Data Sources

Inspect and reuse existing generated reports and runtime endpoints.

Do not assume report paths.

Prefer machine-readable artifacts such as XML, CSV and JSON over parsing HTML.

Use actual report values. Never present illustrative values as measured application data.

Distinguish build-time snapshots from live runtime metrics.

Exclude the dashboard's own requests, routes and components from measurements of the application, or state clearly that they are included.

## 6. Implementation Constraints

- Use plain HTML, CSS and modular vanilla JavaScript.
- Do not introduce a frontend framework.
- Do not introduce new frontend or application dependencies.
- Do not modify Maven plugin configuration.
- Do not modify application business logic or runtime configuration.
- Preserve existing Maven and Gradle build behaviour.
- Use minimal resource mappings where required to access existing reports.
- Serve the dashboard and generated reports only in local development.
- Do not expose arbitrary filesystem paths. Show report paths relative to the project.

If a data adapter is necessary, propose the smallest viable implementation and explain why.

### Baseline Protection

- Do not generate, regenerate, edit or delete the baseline reports: the Surefire, JaCoCo, CycloneDX, Maven Site and `target/reports` output.
- Loading the dashboard must never trigger report generation.
- Run any Maven or Gradle validation in an isolated copy of the project, because a normal build overwrites these reports.
- Record checksums of the baseline reports before implementation, and compare them afterwards.

The enforced Checkstyle output (`target/checkstyle-*`) is not part of the protected baseline. The project's own validate phase rewrites it whenever the application is launched through Maven. Show its timestamp with its result. Keep a read-only copy of these files, taken before implementation, outside the build directory.

### Frontend Architecture

- Organise views and reusable UI components into separate, independently maintainable modules.
- Keep navigation, report extraction, engineering judgement and presentation logically separate.
- Reuse the existing extraction, assessment and presentation architecture wherever possible.
- Maintain a single authoritative source for metric calculations and findings.
- Allow new engineering lenses to be added with minimal changes to existing modules and without lengthening the Overview.

## 7. Acceptance Criteria

These criteria apply to the first cut. Section 2 defines when the first cut as a whole is done.

### Access and Navigation

- The dashboard is accessible locally through PetClinic.
- The Overview is the default view, presents the overall assessment concisely, and does not grow as lenses are added.
- Persistent left-hand navigation reaches every top-level view and all ten lenses, each with a dedicated view.
- Selecting a view replaces the main content, and only the selected view is rendered.
- Views, engineering lenses, investigation topics and findings can be deep linked, and browser back and forward navigation works.
- Layouts work on narrow and wide screens without horizontal clipping.

### Evidence and Reports

- Available evidence is extracted and presented accurately.
- Missing, stale or unsupported evidence is clearly identified and never shown as a healthy result.
- Unavailable reports do not cause the dashboard to fail.
- The Report Library links directly to all available reports, without manual filesystem navigation.
- Lenses, topics and findings link to their relevant original reports.

### Assessment

- Every judgement is supported by evidence and an explicit policy rule.
- Findings are prioritised by engineering impact, with the most important surfaced first.
- Metric calculations and assessment rules are validated by tests.
- Information icons define reports and metrics and link to their explanations.

### Safety

- Existing application behaviour remains unchanged.
- The dashboard and generated reports are unavailable without the development profile and to non-local clients.
- Loading the dashboard triggers no report generation, and baseline reports remain unchanged.

## 8. Out of Scope for the First Cut

Planned for a subsequent phase (section 2):

- New engineering or analysis tools.
- Extensive source-code investigations.
- Detailed educational content and tutorials.
- Controlled regression experiments.
- Historical metric storage, trend analysis and cross-commit comparisons.
- AI-assisted development comparisons, including AI-generated code and with-skills versus without-skills experiments.

Not planned:

- Automated report generation, or regeneration of baseline reports.
- Changes to application business logic, or new application dependencies.
- External dashboards.
- Production deployment.

## 9. Unresolved Constraints

These are known and do not block the first cut, unless the project owner decides otherwise. Section 2 determines how missing evidence is reported.

### Security

| Constraint | Consequence | First-cut position |
|---|---|---|
| `application.properties` exposes every Actuator web endpoint in every profile, without authentication. The dashboard's local-only check does not cover `/actuator`. | Sensitive management endpoints are not restricted to local development. Fixing this changes application configuration, which section 6 forbids. | Report as a security risk. The owner decides separately whether to restrict exposure. |
| The application listens on all network interfaces by default. | During development, Actuator is reachable from the local network. | Document a launch command that binds to the loopback address. |
| Local-only access relies on the client address; the `Host` header is not checked. | A same-host reverse proxy appears local, and DNS rebinding is not prevented. | Do not run the development profile behind a proxy. Host validation goes to the backlog. |
| Raw reports served to local clients contain absolute paths and environment details. | Opening the original files reveals local paths. | The dashboard displays project-relative paths only. Raw files remain local-only. |
| The dashboard's Java classes are packaged in the application and disabled by profile. | Activating the development profile in production would register them, limited to local clients. | Accept. Excluding them needs a build change. |

### Evidence and Implementation

| Constraint | Consequence |
|---|---|
| No vulnerability scan, mutation test, duplication, static analysis, architecture rule, load test or CI history exists. | The related judgements remain Not Assessed. |
| Hibernate statistics are not exposed as metrics. Enabling them needs configuration and possibly a dependency. | Query efficiency remains Not Assessed. |
| Health component details are hidden by configuration. | Only the aggregate health status can be judged. |
| No performance objectives, error-rate requirements or representative workload are defined. | Performance, error-rate and connection-pool values are observations only. |
| HTTP metrics include the dashboard's own requests, and maximum latency is the only tail value exposed. | Own requests are excluded. P95 and P99 latency are unavailable. |
| JaCoCo XML does not record a commit, and predates the dashboard's own Java classes. | Confidence in coverage and complexity is at most Medium. |
| Spring JavaFormat writes no result file. | Formatting compliance remains Not Assessed. A successful launch is not recorded evidence. |
| The generic Checkstyle report uses a ruleset the project does not enforce. | Its violations are observations, not a judgement. |

## 10. Implementation Process

1. Inspect the repository, the available report artifacts and runtime endpoints, and the missing evidence.
2. Propose a single implementation plan covering all remaining lenses. It must conform to sections 4 and 6, list the intended file changes, and identify limitations and security considerations.
3. Obtain approval once, before implementation.
4. Implement the lenses incrementally. Validate each before starting the next, and report progress without requesting approval again.
5. Validate the first cut against the definition of done.

Request further approval only if the work would leave the approved plan: a change to application code or configuration, the build, dependencies, the assessment policy's rules, or the first-cut scope.
