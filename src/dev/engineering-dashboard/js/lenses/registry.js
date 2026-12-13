// Lens registry: the only existing module that changes when a lens is added.
//
// A lens module exports:
//   collect(context)  -> result      reads evidence and assesses it
//   summary(result)   -> { evidenceState?, measuredMetricCount, findings, gaps, headlines }
//   renderSummary(container, result, context)      the lens view's own content
//   topics: [{ id, title, description, render(container, result, context, query) }]
//   judges            ids of the configured evidence signals that become findings. Every other
//                     signal stays listed as a gap.
// Lenses that fit one summary view use defineLens() in shared.js.
//
// Navigation, Overview, Findings and breadcrumbs are derived from this contract. Lenses
// without a module show the evidence signals configured in config/policy-rules.json.

import * as architecture from './architecture/index.js';
import * as codingStandards from './coding-standards/index.js';
import * as database from './database/index.js';
import * as dependencyBuild from './dependency-build/index.js';
import * as maintainability from './maintainability/index.js';
import * as performance from './performance/index.js';
import * as reliability from './reliability/index.js';
import * as security from './security/index.js';
import * as testEffectiveness from './test-effectiveness/index.js';
import * as testing from './testing/index.js';

export const LENS_MODULES = {
  'functional-correctness': testing,
  'security': security,
  'test-effectiveness': testEffectiveness,
  'maintainability': maintainability,
  'architecture': architecture,
  'reliability': reliability,
  'performance': performance,
  'database': database,
  'dependency-build': dependencyBuild,
  'coding-standards': codingStandards,
};
