# Engineering Assessment Policy

## 1. Purpose

Define an explicit, evidence-based policy for assessing application engineering quality.

The policy should emulate the judgement of an experienced senior engineer rather than mechanically reporting tool output.

All assessments must be explainable, reproducible and traceable to evidence.

## 2. Engineering Priority Order

The default priority order for a general-purpose business application is:

| Rank | Engineering Lens | Rationale |
|---|---|---|
| 1 | Functional correctness | Incorrect behaviour undermines the application's purpose. |
| 2 | Security | Security failures can harm users, data and organisations. |
| 3 | Test effectiveness | Determines confidence in existing and future behaviour. |
| 4 | Maintainability | Influences the cost and risk of future changes. |
| 5 | Software architecture | Influences coupling, extensibility and system evolution. |
| 6 | Reliability | Determines dependable behaviour under operational conditions. |
| 7 | Performance | Determines responsiveness and capacity. |
| 8 | Database engineering | Influences data integrity, efficiency and scalability. |
| 9 | Dependency and build health | Influences supply-chain risk and development reliability. |
| 10 | Coding standards | Supports consistency and readability. |

This is a default learning-oriented ranking, not a universal industry standard.

Adjust priorities according to application requirements.

Critical security, data integrity and production availability issues override the default ranking.

## 3. Assessment States

### Good

Available evidence satisfies the relevant assessment policy.

### Needs Attention

Evidence indicates a potential weakness requiring investigation.

### Poor

Evidence demonstrates a significant weakness or failed quality requirement.

### Not Assessed

Evidence is missing, stale, insufficient or unreliable.

### Not Applicable

The metric does not apply to the application.

Missing evidence must never be interpreted as a passing result.

### Evidence States

Assessment states describe engineering health. Evidence states describe the evidence behind them. Report both, and never derive one from the other.

| Evidence state | Meaning |
|---|---|
| Assessed | Evidence was read, and a policy rule or a recorded review was applied. |
| Evidence available, not yet assessed | Evidence exists, but the dashboard does not assess it yet. This is implementation progress, not a health signal. |
| Evidence not collected | No tool run, report or endpoint provides the evidence. |
| Stale evidence | The evidence was produced from different or since-changed code. |
| Incomplete or malformed evidence | Part of the evidence is unreadable, inconsistent, or does not cover all current code. |
| No applicable assessment rule | The evidence can be observed, but no rule or objective turns it into a judgement. |

Consequences for assessment states:

- Stale evidence results in Not Assessed. Report the old observation, but not as a current judgement.
- Unreadable or inconsistent evidence cannot support Good. Failures found in the readable part still count.
- Evidence that is readable but does not cover recently added code can support Good for the code it covers, with at most Medium confidence.

## 4. Policy Classification

Every assessment rule must be classified as one of:

- Objective failure.
- Project-defined quality gate.
- Suggested engineering heuristic.
- Context-dependent operational requirement.

Do not present suggested heuristics as mandatory industry standards.

## 5. Default Assessment Rules

### Functional Correctness

Metric: Test failures and errors.

- Good: All executed tests pass, with a non-empty test suite.
- Poor: One or more unexplained failures or errors.
- Not Assessed: No valid test results.

Policy type: Objective test execution result.

Passing tests must not be described as proof of complete application correctness.

Unexpected skipped tests require investigation.

### Security

Metric: Known vulnerabilities.

- Good: No known critical or high-severity findings within the assessed scope.
- Needs Attention: Findings require exploitability assessment or remediation.
- Poor: Confirmed significant exploitable vulnerabilities or unresolved critical risks.
- Not Assessed: No current vulnerability assessment.

Policy type: Risk-based assessment.

An SBOM must not be treated as evidence that an application is secure.

### Test Effectiveness

Metric: Branch coverage.

- Good: 80% or above.
- Needs Attention: 60% to below 80%.
- Poor: Below 60%.

Metric: Line coverage.

- Good: 80% or above.
- Needs Attention: 60% to below 80%.
- Poor: Below 60%.

Policy type: Suggested heuristic.

These thresholds are starting points, not universal quality standards.

Critical business logic and high-risk paths take precedence over application-wide percentages.

Coverage must not be treated as proof of effective assertions.

### Maintainability

Metric: Cyclomatic complexity per method.

- Good: 1–10.
- Needs Attention: 11–20.
- Poor: Above 20.

Policy type: Suggested heuristic.

Prioritise complex methods with low coverage or significant business responsibilities.

Do not recommend refactoring solely because a threshold is exceeded.

Metric: Code duplication.

- Assess meaningful duplicated logic rather than applying an arbitrary global threshold.
- Prioritise duplication that creates inconsistent business behaviour.

Metric: Static analysis.

- Prioritise confirmed defects and significant maintainability risks.
- Distinguish confirmed findings from potential false positives.

### Software Architecture

Metric: Prohibited dependency cycles and boundary violations.

- Good: No violations of explicitly defined architectural rules.
- Poor: Confirmed violations with significant engineering consequences.
- Not Assessed: No architecture rules or sufficient review evidence.

Policy type: Project-defined architectural requirement.

Do not infer architectural quality from class, package or bean counts.

### Reliability

Metric: Application health.

- Good: Assessed health indicators are healthy.
- Poor: One or more required components are unhealthy.
- Not Assessed: No current health information.

This assessment applies only to observed health, not overall reliability.

Metric: Error rate and recovery.

Assess against defined operational requirements and representative workloads.

Without sufficient traffic or failure testing, classify overall reliability as Not Assessed.

### Performance

Metric: P95 and P99 request latency.

- Good: Within defined performance objectives.
- Needs Attention: Approaching defined limits or demonstrating meaningful degradation.
- Poor: Exceeding defined objectives under representative workloads.
- Not Assessed: No defined objective or insufficient workload evidence.

Do not invent universal latency or throughput thresholds.

Do not infer production performance from an idle local application.

### JVM and Resource Health

Investigate:

- Sustained memory growth.
- Excessive garbage collection pauses.
- Confirmed deadlocks.
- Sustained CPU saturation.
- Thread pool exhaustion.

Use trends and workload context.

A single runtime snapshot is generally insufficient for a broad judgement.

### Database Engineering

Investigate:

- Connection pool saturation.
- Persistent pending connections.
- Slow queries.
- N+1 query patterns.
- Lock contention.
- Data integrity failures.

Assess using representative workloads and database evidence.

Confirmed data integrity failures receive the highest priority.

### Dependency and Build Health

Prioritise:

- Failed builds.
- Dependency conflicts.
- Unsupported dependencies.
- Confirmed unnecessary dependencies.
- Supply-chain risks.

Do not judge quality solely by dependency count or the number of available upgrades.

### Coding Standards

Metric: Checkstyle violations.

- Good: No violations of the project's enforced rules.
- Needs Attention: Meaningful violations or ruleset inconsistencies.
- Poor: Significant confirmed violations of required engineering standards.
- Not Assessed: Active ruleset is unknown or evidence is insufficient.

Generic ruleset violations must not automatically be treated as poor engineering quality.

Metric: Formatting compliance.

- Good: Configured formatting validation passes.
- Poor: Configured formatting validation reports violations.
- Not Assessed: No valid validation result.

Formatting failures are generally lower priority than correctness, security and reliability failures.

## 6. Confidence Levels

### High

Direct, current and reproducible evidence supports the specific judgement.

### Medium

Evidence supports the judgement, but important contextual information is missing.

### Low

Evidence is incomplete, indirect or based on a limited observation.

### Insufficient

No defensible judgement can be made.

Confidence must describe the specific finding, not the application as a whole.

### Freshness and Scope

A matching commit does not prove that evidence is current: uncommitted changes are invisible to it. Judge freshness by comparing both the commit and the source files with the time of the run:

- Current: same commit, and no source file changed since the run.
- Partial: same commit, but main source files changed or test classes were added since the run. Confidence is at most Medium.
- Stale: a different commit, evidence older than the commit, or a test class covered by the run changed afterwards.
- Unknown: the commit or the list of source files is unavailable. Confidence is at most Medium.

## 7. Finding Prioritisation

Rank automated and manual findings together. Keep the evidence type of each finding visible.

Compare findings using these criteria, in order:

1. Potential business or user impact: High, Medium or Low.
2. Severity of the observed problem: Critical, Major, Moderate or Minor.
3. Confidence in the evidence.
4. Actionability: how directly a team can act on the finding.
5. Engineering lens priority (section 2), then importance of the affected execution path. These only order findings that are otherwise equal.

Precedence rule: critical security, data integrity and availability risks come before every other finding, whatever their other ratings.

Present these groups separately:

- Confirmed risks: Poor or Needs Attention, supported by current evidence.
- Assessment gaps: Not Assessed, or evidence that is missing, stale, incomplete, unassessed or without a rule.
- Strengths: Good.

A manual finding is a confirmed risk only while its source references still match the code. Otherwise it becomes an assessment gap until it is reviewed again.

Impact, severity and actionability are judgements, so record why each manual rating was chosen. Do not combine the criteria into a numerical score.
