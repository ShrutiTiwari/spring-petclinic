import assert from 'node:assert/strict';
import { test } from 'node:test';

import { href, parseRoute, startRouter } from '../js/core/router.js';

test('parses paths, queries and the default view', () => {
  assert.deepEqual(parseRoute(''), { path: ['overview'], query: {} });
  assert.deepEqual(parseRoute('#/'), { path: ['overview'], query: {} });
  assert.deepEqual(parseRoute('#/lenses/security'), { path: ['lenses', 'security'], query: {} });
  assert.deepEqual(parseRoute('#/findings?group=gaps'), { path: ['findings'], query: { group: 'gaps' } });
});

test('anchors used by the old single page still open the matching view', () => {
  assert.deepEqual(parseRoute('#reports').path, ['reports']);
  assert.deepEqual(parseRoute('#findings').path, ['findings']);
});

test('links survive a round trip, including spaces, slashes and colons', () => {
  for (const [path, query] of [[['learn', 'catalogue.Test Failures and Errors'], {}], [['findings', 'a/b?c'], {}], [['lenses', 'x', 'test-explorer'], { filter: 'category:unit' }]]) {
    assert.deepEqual(parseRoute(href(path, query)), { path, query });
  }
});

test('a malformed escape does not throw', () => {
  assert.deepEqual(parseRoute('#/findings/%E0%A4%A').path, ['findings', '%E0%A4%A']);
});

/** Just enough browser to exercise history handling. */
function fakeBrowser() {
  const listeners = {};
  const entries = [{ hash: '', state: null }];
  let position = 0;
  const browser = {
    scrollY: 0,
    location: { get hash() { return entries[position].hash; } },
    history: {
      get state() { return entries[position].state; },
      replaceState(state) { entries[position].state = state; },
    },
    addEventListener: (type, listener) => { listeners[type] = listener; },
    scrollTo(x, y) { browser.scrollY = y; },
    scroll(y) { browser.scrollY = y; listeners.scroll(); },
    open(hash) { entries.splice(position + 1); entries.push({ hash, state: null }); position += 1; listeners.hashchange(); },
    go(delta) { position += delta; listeners.hashchange(); },
  };
  return browser;
}

test('back and forward re-render the route and restore its scroll position', () => {
  const browser = fakeBrowser();
  const seen = [];
  startRouter((route) => seen.push(route.path.join('/')), browser);
  browser.scroll(300);
  browser.open('#/findings/M3');
  assert.equal(browser.scrollY, 0, 'new navigation starts at the top');
  browser.go(-1);
  assert.equal(browser.scrollY, 300);
  browser.go(1);
  assert.deepEqual(seen, ['overview', 'findings/M3', 'overview', 'findings/M3']);
});
