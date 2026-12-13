// View table: first path segment -> view. A view receives (model, path segments, query) and
// returns { title, crumbs?, content } or null when the route names something unknown.

import { findingsView } from './findings.js';
import { learnView } from './learn.js';
import { lensesView } from './lenses.js';
import { metadataView } from './metadata.js';
import { overviewView } from './overview.js';
import { reportsView } from './reports.js';

const VIEWS = {
  overview: overviewView,
  findings: findingsView,
  lenses: lensesView,
  reports: reportsView,
  learn: learnView,
  metadata: metadataView,
};

export function resolveView(route, model) {
  const [name, ...rest] = route.path;
  return Object.hasOwn(VIEWS, name) ? VIEWS[name](model, rest, route.query) : null;
}
