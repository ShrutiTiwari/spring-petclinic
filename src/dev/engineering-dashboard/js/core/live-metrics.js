// Live Actuator readings. Parsing is pure; the read functions only fetch. A reading that is
// missing is null, never zero.

// Requests made by this dashboard, by monitoring, or for static files. The dashboard itself
// creates most traffic on a development instance, so counting them would describe the tool.
const NOT_APPLICATION = [/^\/engineering-reports/, /^\/actuator/, /\*\*$/];

export async function readJson(client, url) {
  const response = await client.text(url);
  if (!response.ok) {
    return null;
  }
  try {
    return JSON.parse(response.body);
  } catch {
    return null;
  }
}

/** One meter as { VALUE | COUNT | TOTAL_TIME | MAX, tags }, or null when absent. */
export async function readMetric(client, name, tags = {}) {
  const query = Object.entries(tags).map(([key, value]) => `tag=${encodeURIComponent(`${key}:${value}`)}`).join('&');
  return parseMetric(await readJson(client, `/actuator/metrics/${name}${query ? `?${query}` : ''}`));
}

export function parseMetric(body) {
  if (!Array.isArray(body?.measurements)) {
    return null;
  }
  const statistics = Object.fromEntries(body.measurements.map(({ statistic, value }) => [statistic, value]));
  return { ...statistics, tags: Object.fromEntries((body.availableTags || []).map(({ tag, values }) => [tag, values])) };
}

export function isApplicationUri(uri) {
  return !NOT_APPLICATION.some((pattern) => pattern.test(uri));
}

/** Requests handled by application routes only, or null when HTTP metrics are unavailable. */
export async function readApplicationRequests(client) {
  const all = await readMetric(client, 'http.server.requests');
  if (!all) {
    return null;
  }
  const uris = (all.tags.uri || []).filter(isApplicationUri);
  const routes = await Promise.all(uris.map(async (uri) => {
    const metric = await readMetric(client, 'http.server.requests', { uri });
    const failed = metric?.tags.outcome?.includes('SERVER_ERROR') ? await readMetric(client, 'http.server.requests', { uri, outcome: 'SERVER_ERROR' }) : null;
    return metric && { uri, count: metric.COUNT, totalTime: metric.TOTAL_TIME, max: metric.MAX, serverErrors: failed?.COUNT ?? 0 };
  }));
  return summariseRequests(routes.filter(Boolean));
}

export function summariseRequests(routes) {
  const sum = (key) => routes.reduce((total, route) => total + route[key], 0);
  const count = sum('count');
  return {
    routes,
    count,
    serverErrors: sum('serverErrors'),
    errorRate: count > 0 ? (sum('serverErrors') / count) * 100 : null,
    mean: count > 0 ? sum('totalTime') / count : null,
    max: count > 0 ? Math.max(...routes.map((route) => route.max)) : null,
  };
}
