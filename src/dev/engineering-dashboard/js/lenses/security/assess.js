// Security (pure). No vulnerability scan exists, so nothing here is a judgement. The exposed
// endpoints are judged by the manual configuration review (finding M7), which this lens links
// to and does not repeat.

import { artifactOf, NOT_AVAILABLE } from '../shared.js';

const APPLICATION = 'catalogue.Application Security';
// Endpoints that reveal internals or change behaviour.
const SENSITIVE = ['beans', 'conditions', 'configprops', 'env', 'heapdump', 'httpexchanges', 'logfile', 'loggers', 'mappings', 'prometheus', 'sessions', 'shutdown', 'threaddump'];

export function assessSecurity({ endpoints, inventory, manifest }) {
  const exposed = endpoints ? endpointIds(endpoints) : null;
  const sensitive = exposed?.filter((id) => SENSITIVE.includes(id));
  const framework = inventory?.components.filter((component) => component.group === 'org.springframework.security');
  const sbomUrl = artifactOf(manifest, 'sbom-json')?.url || '#/reports';
  return {
    provenance: 'live-runtime',
    sensitive: sensitive || [],
    notice: 'Known vulnerabilities are Not Assessed: no scan has been run. The figures below describe exposure and inventory only.',
    caveats: [
      exposed ? `Exposed endpoints, from the live Actuator index: ${exposed.join(', ')}.` : 'The Actuator index could not be read.',
      'An SBOM is an inventory, not evidence that the application is secure.',
      'Only configuration was reviewed. Application code was not reviewed for vulnerabilities.',
    ],
    metrics: [
      { label: 'Known vulnerabilities', learn: 'catalogue.Known Dependency Vulnerabilities', href: '#/findings?group=gaps', value: 'Not Assessed', note: 'No scan has been run' },
      { label: 'Sensitive endpoints', learn: APPLICATION, href: '#/findings/M7', observation: true, value: exposed ? String(sensitive.length) : NOT_AVAILABLE, note: exposed ? `of ${exposed.length} exposed; see the review` : null },
      { label: 'Spring Security', learn: APPLICATION, href: sbomUrl, observation: true, value: inventory ? (framework.length ? 'Present' : 'Absent') : NOT_AVAILABLE, note: 'in the SBOM' },
      { label: 'Components to scan', learn: 'catalogue.Software Bill of Materials', href: sbomUrl, observation: true, value: inventory ? String(inventory.components.length) : NOT_AVAILABLE, note: 'inventory, not a scan' },
    ],
    headlines: exposed ? [{ label: 'Sensitive endpoints', learn: APPLICATION, href: '#/lenses/security', value: String(sensitive.length), note: 'exposed by Actuator' }] : [],
  };
}

/** Endpoint ids without the templated variants the index adds, such as 'health-path'. */
export function endpointIds(links) {
  const names = [...links].filter((name) => name !== 'self');
  return names.filter((name) => !names.some((other) => other !== name && name.startsWith(`${other}-`))).sort();
}
