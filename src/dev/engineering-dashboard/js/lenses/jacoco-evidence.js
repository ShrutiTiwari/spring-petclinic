// The one JaCoCo run that the Test effectiveness and Maintainability lenses both read.

import { EVIDENCE, readEvidenceState } from '../core/evidence-state.js';
import { assessFreshness, assessScope } from '../core/freshness.js';
import { parseJacoco } from '../core/jacoco.js';
import { artifactOf } from './shared.js';

export async function readJacoco(context) {
  return jacocoEvidence({
    text: await context.client.artifact('jacoco-xml'),
    manifest: context.manifest,
    runtime: context.runtime,
    reportUrl: context.reports.get('jacoco')?.html?.available ? context.reports.get('jacoco').html.url : null,
  });
}

/** Parsed report with its freshness (pure). */
export function jacocoEvidence({ text, manifest, runtime, reportUrl }) {
  const artifact = artifactOf(manifest, 'jacoco-xml');
  const base = { available: false, report: null, reportUrl, dataUrl: artifact?.url || null, caveats: [] };
  if (!artifact || text === null) {
    return { ...base, evidenceState: EVIDENCE.NOT_COLLECTED, freshness: 'unknown', reliability: {}, caveats: ['No JaCoCo XML report was found.'] };
  }
  let report;
  try {
    report = parseJacoco(text);
  } catch (error) {
    return { ...base, evidenceState: EVIDENCE.INCOMPLETE, freshness: 'unknown', reliability: {}, caveats: [error.message] };
  }
  // JaCoCo names no test classes, so the classes in the Surefire reports stand in for them.
  const executed = (manifest.testReports?.files || []).map((file) => ({
    name: file.name.replace(/^TEST-|\.xml$/g, ''), lastModified: report.startedAt || artifact.lastModified,
  }));
  const scope = assessScope(manifest.sources, executed);
  const freshness = assessFreshness({
    reportCommit: null, runningCommit: runtime.commit, commitTime: runtime.commitTime, lastModified: artifact.lastModified, scope,
  });
  const uncovered = scope && scope.changedMain.length + scope.uncoveredTests.length > 0;
  return {
    ...base,
    available: true,
    report,
    freshness: freshness.verdict,
    evidenceState: readEvidenceState({ available: true, consistent: report.consistent, freshness: uncovered && freshness.verdict !== 'stale' ? 'partial' : freshness.verdict }),
    reliability: { stale: freshness.verdict === 'stale', unreliable: !report.consistent },
    caveats: [...freshness.reasons, report.consistent ? null : 'Package counters do not add up to the report totals.'].filter(Boolean),
  };
}
