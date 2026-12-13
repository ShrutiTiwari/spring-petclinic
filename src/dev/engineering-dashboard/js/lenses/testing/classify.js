// Source-scan extraction and rule-based classification (pure; no DOM, no fetch).
// All patterns and rules come from config/testing-lens.json.

/**
 * Scan a Java test source for the facts the classification and infrastructure rules need.
 * Returns { available: false } when the source could not be read.
 */
export function scanSource(text, config) {
  if (typeof text !== 'string') {
    return { available: false };
  }
  const lines = text.split(/\r?\n/);
  const annotations = new Set();
  lines.forEach((line) => {
    const match = /^\s*@([A-Z]\w*)/.exec(line);
    if (match) {
      annotations.add(match[1]);
    }
  });

  const activeProfiles = [];
  for (const match of text.matchAll(/@ActiveProfiles\(\s*(?:(?:value|profiles)\s*=\s*)?\{?([^)]*)\)/g)) {
    for (const profile of match[1].matchAll(/"([^"]+)"/g)) {
      activeProfiles.push(profile[1]);
    }
  }

  const imageDeclarations = [];
  for (const declaration of config.imageDeclarations) {
    findAll(lines, declaration.pattern).forEach(({ line, match }) => imageDeclarations.push({ image: match[1], line, rule: declaration.id }));
  }

  const composeServices = [];
  findAll(lines, config.composeServiceArguments.pattern).forEach(({ line, match }) => {
    const services = match[1].split(',').map((part) => part.trim()).filter((part) => part && !part.startsWith('-'));
    composeServices.push({ services, line });
  });

  const skipConditions = [];
  for (const condition of config.dockerSkipConditions) {
    findAll(lines, condition.pattern).forEach(({ line }) => skipConditions.push({
      id: condition.id, outcome: condition.outcome, effect: condition.effect, line, text: lines[line - 1].trim(),
    }));
  }

  const provisioning = config.provisioning.filter((rule) => matchesSource(text, rule)).map((rule) => ({ id: rule.id, label: rule.label }));

  return { available: true, text, annotations, activeProfiles, imageDeclarations, composeServices, skipConditions, provisioning };
}

export function classifyTestClass(scan, classification) {
  const styles = new Map(classification.styles.map((style) => [style.id, style]));
  const describe = (rule, styleId) => {
    const style = styles.get(styleId) || styles.get('unclassified');
    return { ruleId: rule.id, style: style.id, styleLabel: style.label, category: style.category, subtype: style.label, reason: rule.reason };
  };
  for (const rule of classification.rules) {
    if (matchesWhen(rule.when, scan)) {
      return describe(rule, rule.style);
    }
  }
  return describe(classification.fallback, classification.fallback.style);
}

/**
 * Refine a class-level style per test method, using the method body where the
 * configuration says the source can tell (for example: does this method send HTTP?).
 * Returns a Map of method name -> { style, styleLabel, category, refined }.
 */
export function classifyMethods(scan, classResult, methodNames, classification) {
  const styles = new Map(classification.styles.map((style) => [style.id, style]));
  const refinement = (classification.methodRefinement || []).find((r) => r.appliesToStyle === classResult.style);
  const bodies = scan && scan.available ? methodBodies(scan.text) : new Map();
  const result = new Map();
  for (const name of methodNames) {
    let styleId = classResult.style;
    let refined = false;
    const body = bodies.get(baseMethodName(name));
    if (refinement && body !== undefined) {
      styleId = refinement.methodMatchesAny.some((pattern) => new RegExp(pattern).test(body)) ? refinement.appliesToStyle : refinement.otherwiseStyle;
      refined = true;
    }
    const style = styles.get(styleId);
    result.set(name, { style: style.id, styleLabel: style.label, category: style.category, refined });
  }
  return result;
}

export function infrastructureTag(scan, classification) {
  const tag = classification.infrastructureTag;
  if (!tag || !scan || !scan.available) {
    return null;
  }
  return tag.sourceMatchesAny.some((pattern) => new RegExp(pattern).test(scan.text)) ? { id: tag.id, label: tag.label } : null;
}

/** Surefire names parameterised tests like name(Type)[1]; the source method is 'name'. */
export function baseMethodName(name) {
  return String(name).split(/[([]/)[0].trim();
}

/** Extract void method bodies by brace matching. Good enough for JUnit test methods. */
export function methodBodies(text) {
  const bodies = new Map();
  const declaration = /^[ \t]*(?:(?:public|protected|private|static|final)\s+)*void\s+(\w+)\s*\([^)]*\)[^{;]*\{/gm;
  let match;
  while ((match = declaration.exec(text)) !== null) {
    let depth = 1;
    let index = declaration.lastIndex;
    while (index < text.length && depth > 0) {
      const character = text[index];
      if (character === '{') {
        depth += 1;
      } else if (character === '}') {
        depth -= 1;
      }
      index += 1;
    }
    if (!bodies.has(match[1])) {
      bodies.set(match[1], text.slice(declaration.lastIndex, index - 1));
    }
  }
  return bodies;
}

export function matchesWhen(when, scan) {
  if (!scan || !scan.available) {
    return false;
  }
  if (when.sourceAvailable !== undefined && when.sourceAvailable !== scan.available) {
    return false;
  }
  if (when.annotationAnyOf && !when.annotationAnyOf.some((name) => scan.annotations.has(name))) {
    return false;
  }
  if (when.annotationNoneOf && when.annotationNoneOf.some((name) => scan.annotations.has(name))) {
    return false;
  }
  if (when.sourceMatchesAny && !when.sourceMatchesAny.some((pattern) => new RegExp(pattern).test(scan.text))) {
    return false;
  }
  if (when.sourceMatchesAll && !when.sourceMatchesAll.every((pattern) => new RegExp(pattern).test(scan.text))) {
    return false;
  }
  if (when.activeProfileAnyOf && !when.activeProfileAnyOf.some((profile) => scan.activeProfiles.includes(profile))) {
    return false;
  }
  return true;
}

export function databaseFor(scan, externalDatabases) {
  return externalDatabases.find((database) => matchesWhen(database.when, scan)) || null;
}

/**
 * Minimal docker-compose.yml reader: top-level services and their image lines.
 * Sufficient for the flat structure used by this project; not a general YAML parser.
 */
export function parseComposeServices(yaml) {
  if (typeof yaml !== 'string') {
    return [];
  }
  const services = [];
  let inServices = false;
  let current = null;
  yaml.split(/\r?\n/).forEach((raw, index) => {
    if (/^services:\s*$/.test(raw)) {
      inServices = true;
      return;
    }
    if (/^\S/.test(raw)) {
      inServices = false;
      current = null;
      return;
    }
    if (!inServices) {
      return;
    }
    const service = /^ {2}([A-Za-z0-9_.-]+):\s*$/.exec(raw);
    if (service) {
      current = { name: service[1], image: null, line: index + 1, imageLine: null };
      services.push(current);
      return;
    }
    const image = /^ {4}image:\s*["']?([^"'\s]+)["']?\s*$/.exec(raw);
    if (image && current) {
      current.image = image[1];
      current.imageLine = index + 1;
    }
  });
  return services;
}

function matchesSource(text, rule) {
  if (rule.sourceMatchesAll && !rule.sourceMatchesAll.every((pattern) => new RegExp(pattern).test(text))) {
    return false;
  }
  if (rule.sourceMatchesAny && !rule.sourceMatchesAny.some((pattern) => new RegExp(pattern).test(text))) {
    return false;
  }
  return Boolean(rule.sourceMatchesAll || rule.sourceMatchesAny);
}

function findAll(lines, pattern) {
  const regex = new RegExp(pattern);
  const found = [];
  lines.forEach((line, index) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) {
      return;
    }
    const match = regex.exec(line);
    if (match) {
      found.push({ line: index + 1, match });
    }
  });
  return found;
}
