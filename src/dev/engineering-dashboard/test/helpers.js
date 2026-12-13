import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DASHBOARD_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PROJECT_DIR = resolve(DASHBOARD_DIR, '..', '..', '..');

export function readJson(relativeToDashboard) {
  return JSON.parse(readFileSync(resolve(DASHBOARD_DIR, relativeToDashboard), 'utf8'));
}

export function readProjectFile(relativeToProject) {
  return readFileSync(resolve(PROJECT_DIR, relativeToProject), 'utf8');
}

/** A Surefire-like suite object as produced by surefire-dom.js. */
export function suite(name, cases, extra = {}) {
  const count = (status) => cases.filter((c) => c.status === status).length;
  return {
    file: `TEST-${name}.xml`,
    url: `/engineering-reports/api/test-reports/TEST-${name}.xml`,
    lastModified: '2026-12-11T16:31:00Z',
    name,
    tests: cases.length,
    failures: count('failed'),
    errors: count('error'),
    skipped: count('skipped'),
    flakes: 0,
    time: cases.reduce((sum, c) => sum + c.time, 0),
    reportFormatVersion: '3.0.2',
    properties: {
      javaVersion: '17.0.12', javaVendor: 'Example', javaSpecification: '17',
      gitCommit: '1a87d2987d2cb7bd4247859db286b068cad1c40c', gitCommitAbbrev: '1a87d29', gitDirty: 'false',
    },
    output: '',
    ...extra,
    cases: cases.map((c) => ({ className: name, message: null, type: null, detail: null, flaky: false, output: '', ...c })),
  };
}
