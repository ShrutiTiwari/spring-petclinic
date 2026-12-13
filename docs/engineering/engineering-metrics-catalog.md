# Engineering Metrics Catalogue

## 1. Purpose

Define the most meaningful metrics for assessing the engineering quality of a software application.

Prioritise actionable engineering signals over exhaustive metric collection.

For each metric, document:

- Definition.
- Importance.
- Data source.
- Calculation.
- Interpretation.
- Limitations.
- Recommended investigation.

Assessment thresholds and ranking rules are defined separately in `engineering-assessment-policy.md`.

## 2. Functional Correctness

### Test Failures and Errors

Source: Maven Surefire, Failsafe or equivalent test reports.

Definition: Number of automated tests that fail assertions or encounter execution errors.

Why it matters: Failures may indicate regressions, incorrect behaviour or environmental problems.

Key metrics:

- Total tests.
- Passed tests.
- Failed tests.
- Test errors.
- Skipped tests.

Calculation: Passed tests = total tests minus failures, errors and skipped tests, using the reporting tool's counting semantics.

Limitations: Passing tests establish confidence only in the behaviour exercised and asserted by those tests.

Investigate:

- Failed assertions.
- Critical business scenarios.
- Unexpected exceptions.
- Skipped tests.
- Flaky tests.

## 3. Security

### Known Dependency Vulnerabilities

Source: OWASP Dependency Check, OSV Scanner or equivalent vulnerability scanner.

Definition: Known security vulnerabilities associated with application dependencies.

Key metrics:

- Critical vulnerabilities.
- High-severity vulnerabilities.
- Affected direct and transitive dependencies.
- Available remediation.

Why it matters: Vulnerable dependencies can expose an otherwise functional application to security threats.

Limitations: Vulnerability severity does not establish exploitability. An SBOM alone is not a vulnerability assessment.

Investigate:

- Reachability and exploitability.
- Available security patches.
- Internet-facing attack surfaces.
- Existing mitigations.

### Application Security

Source: Security tests, static analysis and manual review.

Key signals:

- Authentication weaknesses.
- Authorisation failures.
- Injection vulnerabilities.
- Exposed secrets.
- Sensitive data exposure.

Limitations: Automated scanners cannot establish complete application security.

## 4. Test Effectiveness

### Branch Coverage

Source: JaCoCo.

Definition: Percentage of measured decision branches executed during tests.

Calculation: Covered branches / total branches × 100.

Why it matters: Identifies alternative execution paths that have not been exercised.

Limitations: Does not measure assertion quality. JaCoCo does not count exception handling as branches.

Investigate:

- Untested conditional paths.
- Input validation.
- Critical business decisions.
- Complex methods.

### Line Coverage

Source: JaCoCo.

Definition: Percentage of executable source lines covered during testing.

Calculation: Covered lines / total executable lines × 100.

Why it matters: Identifies code that has not been exercised.

Limitations: Executing a line does not establish correct behaviour.

### Mutation Score

Source: PIT or equivalent mutation testing tool.

Definition: Proportion of relevant code mutations detected by automated tests.

Why it matters: Helps assess whether tests detect meaningful behavioural changes.

Limitations: Equivalent mutations, excluded code and tool-specific counting rules affect interpretation.

## 5. Maintainability and Code Quality

### Cyclomatic Complexity

Source: JaCoCo, PMD or equivalent static analysis.

Definition: Number of independent control-flow paths through a method.

Why it matters: Higher complexity generally increases testing and maintenance effort.

Key metrics:

- Highest method complexity.
- Number of highly complex methods.
- Missed complexity.
- Complexity concentration by class or package.

Limitations: Complexity is not inherently bad. Business rules can legitimately require complex decisions. Avoid judging applications solely by aggregate complexity.

Investigate:

- Highly complex methods.
- Nested conditional logic.
- Complex methods with insufficient coverage.

### Code Duplication

Source: PMD CPD, SonarQube or equivalent analysis.

Definition: Repeated code fragments across the application.

Why it matters: Duplicated business logic can cause inconsistent behaviour and increase maintenance costs.

Limitations: Some duplication is preferable to premature abstraction.

### Static Analysis Findings

Source: SpotBugs, PMD, SonarQube or equivalent.

Key signals:

- Potential bugs.
- Resource leaks.
- Unsafe concurrency.
- Null-handling problems.
- Maintainability findings.

Limitations: Findings require validation and may include false positives.

## 6. Software Architecture

### Dependency Cycles and Boundary Violations

Source: ArchUnit, dependency analysis or architectural review.

Definition: Dependencies that violate intended module or layer boundaries.

Why it matters: Uncontrolled coupling makes components difficult to change, test and reuse.

Investigate:

- Circular package dependencies.
- Controllers bypassing intended service boundaries.
- Domain logic coupled to infrastructure.
- Highly coupled components.

Limitations: Architectural quality depends on application context and intended design.

### Spring Component Inventory

Source: Actuator beans, mappings and conditions endpoints.

Why it matters: Helps understand dependency injection, request routing and auto-configuration.

Limitations: Component counts alone are not indicators of architectural quality.

## 7. Reliability and Observability

### Application Health

Source: Spring Boot Actuator health endpoint.

Definition: Current health status of the application and configured health indicators.

Why it matters: Identifies unavailable or unhealthy components.

Limitations: A healthy status does not establish correctness, resilience or availability over time.

### HTTP Error Rate

Source: Micrometer HTTP request metrics.

Calculation: Relevant failed requests / total relevant requests × 100.

Why it matters: Indicates observed request failures.

Investigate:

- HTTP 5xx responses.
- Unexpected exceptions.
- Repeated endpoint failures.
- Dependency failures.

Limitations: Requires sufficient representative traffic. Expected client errors must be distinguished from server failures.

### Recovery and Resilience

Source: Failure-injection tests and operational observations.

Key signals:

- Recovery time.
- Timeout behaviour.
- Retry behaviour.
- Graceful degradation.
- Resource recovery after failures.

Limitations: Cannot be inferred from health checks alone.

## 8. Performance and JVM

### Request Latency

Source: Micrometer, load testing or distributed tracing.

Key metrics:

- P50 latency.
- P95 latency.
- P99 latency.

Why it matters: Tail latency reveals slow requests that averages may hide.

Limitations: Percentiles require appropriate instrumentation and representative traffic.

### Throughput

Definition: Requests or completed operations per unit of time.

Why it matters: Helps assess application capacity.

Limitations: Throughput must be interpreted alongside latency, error rate and workload characteristics.

### JVM Memory

Source: Actuator JVM memory metrics.

Key signals:

- Heap usage.
- Non-heap usage.
- Memory usage after garbage collection.
- Sustained memory growth.

Why it matters: Helps identify memory pressure and potential leaks.

Limitations: A single memory snapshot is insufficient to diagnose a memory leak.

### Garbage Collection

Source: JVM metrics and Java Flight Recorder.

Key signals:

- GC pause duration.
- GC frequency.
- Time spent in garbage collection.

Why it matters: Excessive garbage collection can affect application responsiveness.

### CPU and Threads

Source: Actuator, thread dumps and Java Flight Recorder.

Key signals:

- Sustained CPU utilisation.
- Blocked threads.
- Deadlocks.
- Thread pool saturation.

Limitations: High CPU or thread counts are not necessarily problems without workload context.

## 9. Database Engineering

### Connection Pool Saturation

Source: HikariCP and Micrometer.

Key signals:

- Active connections.
- Idle connections.
- Maximum connections.
- Pending connection requests.
- Connection acquisition time.

Why it matters: Connection contention can increase latency and cause request failures.

### Query Efficiency

Source: Database statistics, Hibernate statistics and query execution plans.

Key signals:

- Slow queries.
- Excessive query counts.
- N+1 query patterns.
- Missing or ineffective indexes.
- Lock contention.

Limitations: Requires representative data volumes and workloads.

## 10. Dependency and Build Engineering

### Dependency Health

Source: Maven dependency tree and dependency analysis.

Key signals:

- Direct and transitive dependencies.
- Unused declared dependencies.
- Undeclared dependencies.
- Dependency conflicts.
- Unsupported dependencies.

Limitations: Dependency count alone is not a quality measure. Dependency analysis can misclassify reflection-based usage.

### Software Bill of Materials

Source: CycloneDX.

Definition: Inventory of software components and dependencies.

Why it matters: Supports supply-chain visibility, vulnerability assessment and compliance.

Limitations: An SBOM is an inventory, not a security verdict.

### Build Reliability

Source: Maven and CI execution results.

Key signals:

- Build success.
- Build duration.
- Reproducibility.
- Quality gate failures.

## 11. Coding Standards and Formatting

### Checkstyle Violations

Source: Checkstyle.

Definition: Violations of the configured coding rules.

Key signals:

- Violations by severity.
- Violations by rule.
- Violations by file.
- Active ruleset.

Why it matters: Supports consistency and selected coding practices.

Limitations: Results are only meaningful in the context of the configured ruleset. Cosmetic violations must not be confused with functional defects.

### Formatting Compliance

Source: Spring JavaFormat or equivalent formatter.

Definition: Compliance with the project's formatting conventions.

Why it matters: Reduces unnecessary review effort and formatting inconsistency.

Limitations: Formatting compliance does not establish software correctness, maintainability or architectural quality.

## 12. Catalogue Maintenance

Extend this catalogue as new engineering tools and experiments are introduced.

Keep definitions independent of application-specific measurements.

Do not store measured application values in this document.