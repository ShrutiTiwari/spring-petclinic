// Hash router. Parsing and link building are pure; startRouter wires them to the browser.
//   #/lenses/functional-correctness/test-explorer?filter=skipped
//   -> { path: ['lenses', 'functional-correctness', 'test-explorer'], query: { filter: 'skipped' } }

export const DEFAULT_PATH = ['overview'];

export function parseRoute(hash) {
  const [rawPath, rawQuery = ''] = String(hash || '').replace(/^#?\/?/, '').split('?');
  const path = rawPath.split('/').filter(Boolean).map(decode);
  return { path: path.length ? path : [...DEFAULT_PATH], query: Object.fromEntries(new URLSearchParams(rawQuery)) };
}

export function href(path, query) {
  const segments = (Array.isArray(path) ? path : [path]).map(encodeURIComponent).join('/');
  const search = query ? new URLSearchParams(query).toString() : '';
  return `#/${segments}${search ? `?${search}` : ''}`;
}

function decode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Call onRoute for the current and every later route. Each history entry remembers its
 * scroll position, so Back returns to the same place and new navigation starts at the top.
 */
export function startRouter(onRoute, browser = window) {
  const { history, location } = browser;
  const positions = new Map();
  let counter = 0;
  let current = null;
  history.scrollRestoration = 'manual';
  const navigate = () => {
    if (current !== null) {
      positions.set(current, lastScroll);
    }
    const known = history.state?.dashboardEntry;
    const initial = current === null;
    current = known ?? `${Date.now()}-${counter += 1}`;
    if (known === undefined) {
      history.replaceState({ ...history.state, dashboardEntry: current }, '');
    }
    onRoute(parseRoute(location.hash), { initial });
    browser.scrollTo(0, positions.get(current) ?? 0);
    lastScroll = browser.scrollY;
  };
  // The browser may move the page before hashchange fires, so track scrolling continuously.
  let lastScroll = 0;
  browser.addEventListener('scroll', () => { lastScroll = browser.scrollY; }, { passive: true });
  browser.addEventListener('hashchange', navigate);
  navigate();
}
