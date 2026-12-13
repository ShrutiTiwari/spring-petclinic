// Which ruleset produced each Checkstyle result (pure). Two unrelated runs write Checkstyle
// files: the build's enforced check (XML) and the Maven Site report (HTML). Their counts
// must never be compared or shown as one result.

/** The build's own check: target/checkstyle-result.xml with target/checkstyle-checker.xml. */
export function enforcedCheckstyle({ resultXml, rulesetXml, pomText }) {
  const modules = [...(rulesetXml || '').matchAll(/<module\s+name="([^"]+)"/g)]
    .map((match) => match[1].split('.').pop())
    .filter((name) => !['Checker', 'TreeWalker', 'SuppressionFilter'].includes(name));
  const configured = /<configLocation>([^<]+)<\/configLocation>/.exec(pomText || '')?.[1] || null;
  if (!resultXml || !/<checkstyle\b/.test(resultXml)) {
    return null;
  }
  const files = (resultXml.match(/<file\b/g) || []).length;
  return {
    ruleset: modules.length ? modules.join(', ') : 'unknown ruleset',
    detail: configured ? `configured in pom.xml as ${configured}` : 'ruleset location not found in pom.xml',
    version: /<checkstyle\s+version="([^"]+)"/.exec(resultXml)?.[1] || null,
    violations: (resultXml.match(/<error\b/g) || []).length,
    files,
    scope: `${files} files listed. Checkstyle caches files that already passed and leaves them out, so this is not the number of files covered.`,
    enforced: true,
  };
}

/** The Maven Site report: target/reports/checkstyle.html. */
export function siteCheckstyle(html) {
  const text = (html || '').replace(/<[^>]+>/g, ' ').replace(/&#160;|&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const source = /results of Checkstyle ([\d.]+) with (\S+) ruleset/.exec(text);
  if (!source) {
    return null;
  }
  const summary = /Summary Files Info Warnings Errors (\d+) (\d+) (\d+) (\d+)/.exec(text);
  return {
    ruleset: source[2],
    detail: "the Maven plugin's generic default, not configured by this project",
    version: source[1],
    violations: summary ? Number(summary[2]) + Number(summary[3]) + Number(summary[4]) : null,
    files: summary ? Number(summary[1]) : null,
    scope: summary ? `${summary[1]} files checked.` : 'Summary table not recognised.',
    enforced: false,
  };
}
