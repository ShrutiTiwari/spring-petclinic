// Report registry resolution (pure): is a report available, and if not, why?

export const AVAILABILITY = Object.freeze({ AVAILABLE: 'available', UNAVAILABLE: 'unavailable', NO_HTML: 'no-html' });

/** Resolve one registry item against the manifest and the live Actuator index (pure). */
export function resolveReport(item, manifest, runtime) {
  const artifacts = new Map((manifest?.artifacts || []).map((artifact) => [artifact.id, artifact]));
  const html = item.html ? artifacts.get(item.html) : null;
  const extraHtml = (item.extraHtml || []).map((id) => artifacts.get(id)).filter((artifact) => artifact?.available);
  const data = (item.data || []).map((id) => artifacts.get(id)).filter(Boolean);
  let live = null;
  if (item.live) {
    const endpointExposed = runtime.endpoints?.has(item.live.endpoint);
    const metricPresent = !item.live.metric || (runtime.metricNames || []).includes(item.live.metric);
    live = { path: item.live.path, available: Boolean(endpointExposed && metricPresent), reason: !runtime.endpoints ? 'Actuator index unreachable' : (!endpointExposed ? `Endpoint '${item.live.endpoint}' not exposed` : (!metricPresent ? `Metric '${item.live.metric}' not registered` : null)) };
  }
  const testReports = item.testReports ? manifest?.testReports : null;

  let status;
  let reason = null;
  if (item.noReport) {
    status = AVAILABILITY.NO_HTML;
    reason = item.noReport;
  } else if (item.noHtml) {
    status = data.some((artifact) => artifact.available) || live?.available ? AVAILABILITY.NO_HTML : AVAILABILITY.UNAVAILABLE;
    reason = status === AVAILABILITY.NO_HTML ? item.noHtml : 'Neither the machine-readable files nor the live endpoint were found.';
  } else if (html) {
    status = html.available ? AVAILABILITY.AVAILABLE : AVAILABILITY.UNAVAILABLE;
    reason = html.available ? null : `Not found. Searched: ${html.candidates.join(', ')}`;
  } else if (live) {
    status = live.available ? AVAILABILITY.AVAILABLE : AVAILABILITY.UNAVAILABLE;
    reason = live.reason;
  } else {
    status = AVAILABILITY.UNAVAILABLE;
    reason = 'No report location configured.';
  }
  return { item, status, reason, html, extraHtml, data, live, testReports };
}

/** Every registry item resolved once, by id. */
export function resolveReports(registry, manifest, runtime) {
  return new Map(registry.groups.flatMap((group) => group.items).map((item) => [item.id, resolveReport(item, manifest, runtime)]));
}
