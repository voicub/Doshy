#!/usr/bin/env node
// The feature table of docs/architecture.md: files and lines of code per feature, counted from the file system.
//   node scripts/arch/status.mjs            prints the table
//   node scripts/arch/status.mjs --write    also rewrites the table between the STATUS markers of docs/architecture.md
// src/core counts as `core` and src/app/_shell as `shell`; tests are not counted.
import { readFileSync, writeFileSync } from 'node:fs';
import { FEATURES } from './features.mjs';
import { listFiles } from './lib/repo.mjs';

const DOC = 'docs/architecture.md';
const EXTRA = {
  core: 'Cross-cutting services, libs and UI primitives (src/core).',
  shell: 'Composition components where features meet (src/app/_shell).',
};
const stats = {};
for (const f of listFiles()) {
  const m = /^src\/features\/([^/]+)\//.exec(f);
  const name = m
    ? m[1]
    : f.startsWith('src/core/')
      ? 'core'
      : f.startsWith('src/app/_shell/')
        ? 'shell'
        : null;
  if (!name) continue;
  const s = (stats[name] ??= { files: 0, lines: 0 });
  s.files++;
  s.lines += readFileSync(f, 'utf8').split('\n').length;
}
const rows = Object.entries(stats).sort((a, b) => a[0].localeCompare(b[0]));
const table = [
  '| feature | files | lines | what |',
  '|---|---|---|---|',
  ...rows.map(
    ([name, s]) => `| ${name} | ${s.files} | ${s.lines} | ${FEATURES[name] ?? EXTRA[name] ?? ''} |`,
  ),
];
const out = `${table.join('\n')}\n\nTotal: ${rows.reduce((n, [, s]) => n + s.files, 0)} files in ${rows.length} areas.`;
if (process.argv.includes('--write')) {
  const text = readFileSync(DOC, 'utf8');
  if (!text.includes('STATUS:BEGIN')) throw new Error(`${DOC} has no STATUS markers`);
  writeFileSync(
    DOC,
    text.replace(/(<!-- STATUS:BEGIN -->\n)[\s\S]*?(<!-- STATUS:END -->)/, `$1${out}\n$2`),
  );
}
console.log(out);
