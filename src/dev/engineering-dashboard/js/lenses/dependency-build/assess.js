// Dependency and build health (pure). The policy forbids judging by dependency count, and no
// conflict, support or build-history evidence exists, so everything here is an observation.

import { artifactOf, NOT_AVAILABLE } from '../shared.js';

const HEALTH = 'catalogue.Dependency Health';
const SBOM = 'catalogue.Software Bill of Materials';

export function assessDependencies({ inventory, manifest, reportUrl }) {
  const sbom = artifactOf(manifest, 'sbom-json');
  const pom = artifactOf(manifest, 'pom');
  const source = reportUrl || sbom?.url || '#/reports';
  const data = sbom?.url || '#/reports';
  const outdated = sbom && pom && Date.parse(pom.lastModified) > Date.parse(sbom.lastModified);
  const count = (items) => (inventory ? String(items(inventory).length) : NOT_AVAILABLE);
  return {
    provenance: 'build-snapshot',
    licences: inventory?.licences || [],
    sbomUrl: sbom?.url || null,
    notice: inventory ? null : (sbom ? 'The SBOM could not be read.' : 'No SBOM was found, so the dependency inventory is unavailable.'),
    caveats: inventory ? [
      'The SBOM lists the dependencies packaged or used at run time. It omits test dependencies.',
      'An inventory cannot show conflicts, unused declarations or unsupported versions.',
      'No build result is recorded: the presence of reports does not prove that a build succeeded.',
      outdated ? 'pom.xml changed after the SBOM was written, so the inventory may be out of date.' : null,
    ].filter(Boolean) : [],
    metrics: [
      { label: 'Components', learn: SBOM, href: source, observation: true, value: count((i) => i.components), note: inventory?.direct != null ? `${inventory.direct} direct, ${inventory.transitive} transitive` : null },
      { label: 'Pre-release versions', learn: HEALTH, href: data, observation: true, value: count((i) => i.preRelease), note: 'snapshot, milestone or candidate' },
      { label: 'Without a licence', learn: SBOM, href: data, observation: true, value: count((i) => i.unlicensed), note: inventory ? `${inventory.licences.length} licence names in use` : null },
    ],
  };
}
