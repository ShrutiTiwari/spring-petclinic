# Engineering Health Dashboard — Enhancement Backlog

Work deferred from the first cut (v0.1). None of it is needed for the definition of done in the specification.

## Decisions for the project owner

- Restrict Actuator exposure outside the development profile (finding M7). This changes application configuration.
- Define performance objectives, an acceptable error rate and a representative workload. Without them, the Performance, Database and error-rate readings cannot be judged.
- Define architecture rules, for example whether controllers may use repositories directly.

## Missing evidence

| Lens | Evidence | Possible source |
|---|---|---|
| Security | Known vulnerabilities | OWASP Dependency-Check or OSV-Scanner |
| Security | Security tests and static analysis | Security-focused tests, SpotBugs with security rules |
| Test effectiveness | Mutation score | PIT |
| Functional correctness | Flaky test rate, test phase duration | Surefire reruns, CI history |
| Maintainability | Duplication, static analysis | PMD CPD, SpotBugs |
| Software architecture | Package cycles and boundary violations | ArchUnit |
| Reliability | Recovery and resilience | Failure-injection tests |
| Performance | P95 and P99 latency, throughput | Percentile configuration, a load test |
| Database engineering | Query counts, slow queries, cache effectiveness | Hibernate statistics, cache metrics |
| Dependency and build health | Conflicts, unused and unsupported dependencies, build history | Maven dependency analysis, CI history |
| Coding standards | Formatting result | A recorded Spring JavaFormat result |

## Dashboard improvements

- Check the `Host` header as well as the client address, to prevent DNS rebinding.
- Exclude the dashboard's Java classes from the production package. This changes the build.
- Detect changes to non-Java files, so that the freshness of Checkstyle and SBOM results can be judged fully.
- Decide how evidence stays current after commits that do not touch the assessed code. Today any new commit makes the test evidence stale.
- Record the commit with the JaCoCo report, so that coverage confidence can exceed Medium.
- Add investigation topics where a lens needs them, such as coverage by class or complexity against coverage.
- Extend explanations with interpretation guidance, common mistakes and decisions.
- Add automated browser tests for navigation and layout. They are checked by hand today.
- Derive statements such as "no scan has been run" and "Spring JavaFormat writes no result file" from evidence. They are fixed text today and would become wrong if that evidence appeared.
- Count the Functional correctness lens's measured metrics instead of using the fixed number in `lenses/testing/assess.js`.
- Merge the two SBOM readers (`parseSbom` in `core/build-metadata.js` and `parseInventory` in `core/sbom.js`).
- Investigate the intermittent `CrashControllerIntegrationTests` failure if it happens again: record which process owns the port.

## Later phases

- Controlled engineering experiments.
- Historical storage and comparison between commits.
- Evaluation of AI-assisted development with and without reusable engineering skills.
