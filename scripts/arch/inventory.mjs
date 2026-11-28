#!/usr/bin/env node
// Prints the feature inventory (size, layers, DI modules, dependencies, wave) from docs/architecture/feature-map.json.
//   node scripts/arch/inventory.mjs [--write]   --write replaces the block between INVENTORY markers in docs/architecture.md
import { readFileSync, writeFileSync } from 'node:fs';
import { CORE_LEFTOVERS, FEATURES, HOTSPOTS, WAVES } from './features.mjs';

const rows = JSON.parse(readFileSync('docs/architecture/feature-map.json', 'utf8'));
const stats = {};
const deps = {};
const pascal = (s) => s.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
for (const [file, r] of Object.entries(rows)) {
  const s = (stats[r.feature] ??= {
    files: 0,
    lines: 0,
    layers: {},
    server: false,
    browser: false,
    hot: [],
  });
  s.files++;
  s.lines += r.lines;
  s.layers[r.layer] = (s.layers[r.layer] ?? 0) + 1;
  if (/^src\/(lib\/(server|db)\/|app\/api\/)/.test(file)) s.server = true;
  if (r.layer === 'data' && !/^src\/lib\/(server|db)\//.test(file)) s.browser = true;
  if (r.layer === 'application' && /store/i.test(file)) s.browser = true;
  for (const u of r.usedBy)
    if (u !== r.feature) (deps[u] ??= {})[r.feature] = (deps[u][r.feature] ?? 0) + 1;
}
const waveOf = {};
for (const w of WAVES)
  for (const agent of w.agents)
    for (const f of agent) waveOf[f.split(' ')[0].replace(':', '')] = w.wave;
const names = Object.keys(FEATURES).sort();
const dependedOn = (f) => Object.entries(deps).filter(([u, d]) => u !== f && d[f]).length;
const lines = [
  '| feature | wave | files | lines | layers (d/data/app/pres) | DI modules | depends on (features) | used by |',
  '|---|---|---|---|---|---|---|---|',
];
for (const f of names) {
  const s = stats[f] ?? { files: 0, lines: 0, layers: {}, server: false, browser: false };
  const l = s.layers;
  const mods =
    [s.browser && `${pascal(f)}Module`, s.server && `${pascal(f)}ServerModule`]
      .filter(Boolean)
      .join(', ') || 'none (pure)';
  const dep = Object.entries(deps[f] ?? {})
    .filter(([k]) => k !== f && k !== 'core' && k !== 'shell')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k]) => k)
    .join(', ');
  lines.push(
    `| ${f} | ${waveOf[f] ?? '?'} | ${s.files} | ${s.lines} | ${l.domain ?? 0}/${l.data ?? 0}/${l.application ?? 0}/${l.presentation ?? 0} | ${mods} | ${dep} | ${dependedOn(f)} |`,
  );
}
const waves = WAVES.map((w) => {
  const rowsOf = w.agents.map((a, i) => {
    const size = a.reduce((n, f) => n + (stats[f.split(' ')[0].replace(':', '')]?.lines ?? 0), 0);
    return `${i + 1}. ${a.join(' + ')}${size ? ` (about ${size} lines)` : ''}`;
  });
  return `**Wave ${w.wave}: ${w.name}**\n\n${rowsOf.join('\n')}`;
});
const hot = Object.entries(HOTSPOTS).map(
  ([file, [owner, wave, note]]) =>
    `| \`${file}\` | ${rows[file]?.usedBy.length ?? '-'} | ${owner} (${wave}) | ${note} |`,
);
const out = [
  '### Features',
  '',
  lines.join('\n'),
  '',
  'Plus `core` (src/core, mostly done) and `shell` (src/app/_shell, wave 4). "DI modules" is a first guess from where the code lives (server code or browser clients and stores); a pure feature needs none.',
  '',
  '### Waves',
  '',
  waves.join('\n\n'),
  '',
  "A wave starts when the previous one is merged. Inside a wave the agents own disjoint file sets (the rows of their features in the feature map) and never edit each other's files; a shared file belongs to the owner named in the hot spot table.",
  '',
  '### Hot spots',
  '',
  '| file | features using it | owner | decision |',
  '|---|---|---|---|',
  ...hot,
  '',
  '### Core leftovers',
  '',
  'Files that belong in `src/core` or the shell but still depend on a feature or on legacy code:',
  '',
  '| file | why it is not in core yet |',
  '|---|---|',
  ...CORE_LEFTOVERS.map(([f, why]) => `| ${f} | ${why} |`),
].join('\n');
if (process.argv.includes('--write')) {
  const doc = 'docs/architecture.md';
  const text = readFileSync(doc, 'utf8');
  const next = text.replace(
    /(<!-- INVENTORY:BEGIN -->\n)[\s\S]*?(\n<!-- INVENTORY:END -->)/,
    `$1${out}$2`,
  );
  if (next === text && !text.includes('INVENTORY:BEGIN'))
    throw new Error('docs/architecture.md has no INVENTORY markers');
  writeFileSync(doc, next);
}
console.log(out);
