// Read-only access to configuration, build evidence and live endpoints. Every request may
// fail; a failure is returned as data so it becomes missing evidence, never a broken page.

const UI = '/engineering-reports/ui';
const API = '/engineering-reports/api';

export function createEvidenceClient(fetchFunction = (...args) => fetch(...args)) {
  const cache = new Map();

  async function request(url) {
    try {
      const response = await fetchFunction(url, { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) {
        return { ok: false, url, status: response.status, error: `HTTP ${response.status}` };
      }
      return { ok: true, url, status: response.status, body: await response.text() };
    } catch (error) {
      return { ok: false, url, status: 0, error: error.message || String(error) };
    }
  }

  function text(url) {
    if (!cache.has(url)) {
      cache.set(url, request(url));
    }
    return cache.get(url);
  }

  async function json(url) {
    const response = await text(url);
    try {
      return response.ok ? JSON.parse(response.body) : null;
    } catch {
      return null;
    }
  }

  async function artifact(id) {
    const response = await text(`${API}/artifacts/${encodeURIComponent(id)}`);
    return response.ok ? response.body : null;
  }

  async function runtime() {
    const [index, info, metrics, jvmInfo] = await Promise.all([
      json('/actuator'), json('/actuator/info'), json('/actuator/metrics'), json('/actuator/metrics/jvm.info'),
    ]);
    return {
      endpoints: index?._links ? new Set(Object.keys(index._links)) : null,
      infoAvailable: Boolean(info),
      info,
      commit: info?.git?.commit?.id || null,
      commitTime: info?.git?.commit?.time || null,
      javaTarget: info?.build?.java?.target || null,
      metricNames: metrics?.names || null,
      runtimeJava: jvmInfo?.availableTags?.find((tag) => tag.tag === 'version')?.values?.[0] || null,
    };
  }

  return {
    text,
    artifact,
    runtime,
    ui: (path) => json(`${UI}/${path}`),
    manifest: () => json(`${API}/manifest`),
  };
}

/** URL and display path of a manual finding's source reference. */
export function referenceLocation(reference) {
  if (reference.type === 'source') {
    return {
      url: `${API}/sources/${reference.root}/${encodeURIComponent(reference.className)}`,
      path: `src/${reference.root}/java/${reference.className.replace(/\./g, '/')}.java`,
    };
  }
  return { url: `${API}/artifacts/${encodeURIComponent(reference.artifactId)}`, path: reference.path || reference.artifactId };
}
