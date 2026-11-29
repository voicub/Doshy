#!/usr/bin/env node
// Migration progress per feature: files still in the legacy folders versus files already under src/features (or src/core).
//   node scripts/arch/status.mjs            prints the table
//   node scripts/arch/status.mjs --write    also rewrites the table between the STATUS markers of docs/architecture.md
// Remaining = rows of docs/architecture/feature-map.json whose old path still exists. Migrated = files under src/features/<feature>
// (src/core for core, src/app/_shell for shell), counted from the file system, so renames after the move do not matter.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { FEATURES } from './features.mjs';
import { listFiles } from './lib/repo.mjs';

const MAP = 'docs/architecture/feature-map.json';
const DOC = 'docs/architecture.md';
const map = existsSync(MAP) ? JSON.parse(readFileSync(MAP, 'utf8')) : {};
const files = new Set(listFiles());
const stats = {};
const slot = (f) => (stats[f] ??= { remaining: 0, migrated: 0, lines: 0 });
for (const [old, row] of Object.entries(map)) {
  const s = slot(row.feature);
  s.lines += row.lines;
  if (files.has(old) && row.newPath !== old) s.remaining++; // routes and shell files keep their path
}
for (const f of files) {
  const m =
    /^src\/features\/([^/]+)\//.exec(f) ??
    (f.startsWith('src/core/')
      ? [null, 'core']
      : f.startsWith('src/app/_shell/')
        ? [null, 'shell']
        : null);
  if (m) slot(m[1]).migrated++;
}
const rows = Object.entries(stats).sort((a, b) => a[0].localeCompare(b[0]));
const state = (s) =>
  s.remaining === 0 && s.migrated > 0 ? 'migrated' : s.migrated > 0 ? 'in progress' : 'legacy';
const table = [
  '| feature | state | migrated | remaining | lines | what |',
  '|---|---|---|---|---|---|',
  ...rows.map(
    ([name, s]) =>
      `| ${name} | ${state(s)} | ${s.migrated} | ${s.remaining} | ${s.lines} | ${FEATURES[name] ?? (name === 'core' ? 'Cross-cutting services, libs and UI primitives (src/core).' : name === 'shell' ? 'Composition components where features meet (src/app/_shell).' : '')} |`,
  ),
];
const total = rows.reduce((a, [, s]) => ({ m: a.m + s.migrated, r: a.r + s.remaining }), {
  m: 0,
  r: 0,
});
const out = `${table.join('\n')}\n\nTotal: ${total.m} migrated, ${total.r} remaining.`;
if (process.argv.includes('--write')) {
  const text = readFileSync(DOC, 'utf8');
  const next = text.replace(
    /(<!-- STATUS:BEGIN -->\n)[\s\S]*?(<!-- STATUS:END -->)/,
    `$1${out}\n$2`,
  );
  if (next === text && !text.includes('STATUS:BEGIN'))
    throw new Error(`${DOC} has no STATUS markers`);
  writeFileSync(DOC, next);
}
console.log(out);
