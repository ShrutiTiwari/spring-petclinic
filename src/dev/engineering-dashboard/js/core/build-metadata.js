// Parsers for build metadata files (pure).

export function parseProperties(text) {
  const properties = {};
  for (const line of (text || '').split(/\r?\n/)) {
    const match = /^\s*([^#!][^=:]*?)\s*[=:]\s*(.*)$/.exec(line);
    if (match) {
      properties[match[1]] = match[2].replace(/\\:/g, ':');
    }
  }
  return properties;
}

/** Tool versions declared in pom.xml (pure). */
export function declaredToolVersions(pomText) {
  if (!pomText) {
    return [];
  }
  const versions = [];
  const parent = /<parent>[\s\S]*?<artifactId>([^<]+)<\/artifactId>\s*<version>([^<]+)<\/version>[\s\S]*?<\/parent>/.exec(pomText);
  if (parent) {
    versions.push({ tool: parent[1], version: parent[2], source: 'pom.xml <parent>' });
  }
  const properties = /<properties>([\s\S]*?)<\/properties>/.exec(pomText);
  if (properties) {
    for (const match of properties[1].matchAll(/<([\w.-]+)\.version>([^<]+)<\/\1\.version>/g)) {
      if (match[1] !== 'java' && !match[1].startsWith('webjars')) {
        versions.push({ tool: match[1], version: match[2], source: 'pom.xml <properties>' });
      }
    }
  }
  return versions;
}

/** CycloneDX spec version and generating tools, or null when the SBOM is unreadable. */
export function parseSbom(text) {
  if (!text) {
    return null;
  }
  try {
    const bom = JSON.parse(text);
    const tools = bom.metadata?.tools;
    const list = Array.isArray(tools) ? tools : (tools?.components || []);
    return { specVersion: bom.specVersion, tools: list.map((tool) => ({ name: tool.name, version: tool.version })) };
  } catch {
    return null;
  }
}
