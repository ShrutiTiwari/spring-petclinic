// Coding standards (pure). Only the ruleset the build enforces is judged (policy §5). The
// generic Maven Site report uses rules this project never adopted, so it is observed only.

import { enforcedCheckstyle, siteCheckstyle } from '../../core/checkstyle-provenance.js';
import { EVIDENCE, readEvidenceState } from '../../core/evidence-state.js';
import { automatedFinding } from '../../core/findings.js';
import { assessFreshness, changedSince } from '../../core/freshness.js';
import { artifactOf, NOT_AVAILABLE, toneOf } from '../shared.js';

const LEARN = 'catalogue.Checkstyle Violations';
const RULE = 'checkstyle.enforced';

export function assessCodingStandards({ resultXml, rulesetXml, pomText, siteHtml, siteUrl, manifest, runtime }, policy) {
  const artifact = artifactOf(manifest, 'checkstyle-xml');
  const enforced = enforcedCheckstyle({ resultXml, rulesetXml, pomText });
  const complete = Boolean(enforced) && /<\/checkstyle>\s*$/.test(resultXml);
  const rulesetKnown = Boolean(enforced) && enforced.ruleset !== 'unknown ruleset';
  const site = siteCheckstyle(siteHtml);
  const freshness = artifact ? assessFreshness({
    runningCommit: runtime.commit, commitTime: runtime.commitTime, lastModified: artifact.lastModified,
    scope: manifest.sources ? { changedTests: [], uncoveredTests: [], changedMain: changedSince(manifest.sources.main, artifact.lastModified) } : null,
  }) : { verdict: 'unknown', reasons: ['No result of the enforced Checkstyle run was found.'] };
  const evidenceState = !artifact ? EVIDENCE.NOT_COLLECTED
    : readEvidenceState({ available: complete && rulesetKnown, unreadable: complete && rulesetKnown ? 0 : 1, freshness: freshness.verdict });
  const caveats = [
    ...freshness.reasons,
    artifact && !complete ? 'The Checkstyle result is unreadable or truncated.' : null,
    enforced && !rulesetKnown ? 'The ruleset behind the result is unknown.' : null,
    artifact ? 'Only changes to main Java sources are detected; this check also covers other files.' : null,
    artifact ? 'Maven rewrites this result in its validate phase, so it describes the last launch or build.' : null,
  ].filter(Boolean);

  const assessment = policy.qualify(
    policy.evaluate(RULE, { available: complete && rulesetKnown, value: enforced?.violations }),
    { stale: freshness.verdict === 'stale' });
  const finding = automatedFinding({
    policy, evidenceState, assessment,
    id: RULE, metricKey: LEARN, metricName: 'Enforced Checkstyle violations',
    value: enforced ? `${enforced.violations} violations (${enforced.ruleset})` : 'No measurement',
    evidence: enforced ? [`Ruleset: ${enforced.ruleset}, ${enforced.detail}. Checkstyle ${enforced.version || 'version unknown'}.`, enforced.scope, `Result written ${artifact?.lastModified ?? 'at an unknown time'}.`] : caveats,
    confidence: policy.confidence(enforced ? 'direct' : 'missing', freshness.verdict, caveats),
    investigate: enforced?.violations ? ['Open the result file and fix or justify each violation.'] : ['Decide whether the enforced rules are broad enough: see what the ruleset actually checks.'],
    reportLink: artifact ? { label: 'Checkstyle result (XML)', url: artifact.url } : null,
  });

  return {
    provenance: 'build-snapshot',
    evidenceState, caveats, findings: [finding],
    metrics: [
      { label: 'Enforced violations', learn: LEARN, href: `#/findings/${RULE}`, tone: toneOf(finding.state), value: enforced ? String(enforced.violations) : NOT_AVAILABLE, note: enforced ? `${finding.state} · ${enforced.ruleset}` : 'Not Assessed' },
      { label: 'Generic violations', learn: LEARN, href: siteUrl || '#/reports', observation: true, value: site?.violations != null ? String(site.violations) : NOT_AVAILABLE, note: site ? `${site.ruleset}, not enforced by this project` : 'No generic report' },
      { label: 'Formatting', learn: 'catalogue.Formatting Compliance', href: '#/learn/tools.spring-javaformat', value: 'Not Assessed', note: 'Spring JavaFormat writes no result file' },
    ],
    headlines: enforced ? [{ label: 'Enforced style violations', learn: LEARN, href: '#/lenses/coding-standards', tone: toneOf(finding.state), value: String(enforced.violations), note: finding.state }] : [],
  };
}
