// CycloneDX inventory extraction (pure). An SBOM lists components. It is not a vulnerability
// scan, so nothing here may be used as evidence that the application is secure.

const PRE_RELEASE = /(SNAPSHOT|alpha|beta|[.-]M\d+|[.-]RC\d*|[.-]CR\d+)/i;

/** @returns the inventory, or null when the text is not a readable SBOM */
export function parseInventory(text) {
  let bom;
  try {
    bom = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(bom?.components)) {
    return null;
  }
  const components = bom.components.map((component) => ({
    ref: component['bom-ref'],
    id: [component.group, component.name].filter(Boolean).join(':'),
    group: component.group || '',
    version: component.version || '',
    licences: (component.licenses || []).map((entry) => entry.license?.id || entry.license?.name || entry.expression).filter(Boolean),
  }));
  const known = new Set(components.map((component) => component.ref));
  const root = (bom.dependencies || []).find((entry) => entry.ref === bom.metadata?.component?.['bom-ref']);
  const direct = root ? (root.dependsOn || []).filter((ref) => known.has(ref)).length : null;
  const licences = new Map();
  components.forEach((component) => component.licences.forEach((licence) => licences.set(licence, (licences.get(licence) || 0) + 1)));
  return {
    components,
    direct,
    transitive: direct === null ? null : components.length - direct,
    preRelease: components.filter((component) => PRE_RELEASE.test(component.version)),
    unlicensed: components.filter((component) => component.licences.length === 0),
    licences: [...licences].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
