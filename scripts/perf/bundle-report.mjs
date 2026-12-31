#!/usr/bin/env node
// Attributes the production client JS of a build to packages and features, byte for byte, using the browser source maps.
//
//   DOSHY_SOURCEMAPS=1 npx next build                       # in the checkout to measure (next.config.ts then writes .map files)
//   node scripts/perf/bundle-report.mjs [--dir <checkout>] [--chunks [--sources]] [--dups 40] [--top 25] [--json out.json] [--loaded load-bench.json] [--files 40 [--match feature:catalog]]
// `--files N` also lists the N biggest source files of the cold first visit (needs --loaded) and of the up-front scripts; `--match` keeps the files whose path contains the text.
//
// Output bytes are attributed by decoding each map's `mappings` (the bytes between one mapped segment and the next belong to the first one).
// gzip is the chunk's gzip size shared out in proportion to the raw bytes. "Up front" = the chunks the page's HTML names (route-bundle-stats.json of the
// build for "/"); "On demand" = every other chunk (behind a dynamic import). `--loaded` takes the JSON of `scripts/perf/load-bench.mjs --out`
// (run against `next start` of the SAME build) and adds what the cold first visit really downloaded. Deterministic for one build.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const opt = (name, fallback) =>
  argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : fallback;
const dir = resolve(opt('dir', '.'));
const top = Number(opt('top', '25'));
const chunkDir = join(dir, '.next/static/chunks');
if (!existsSync(chunkDir))
  throw new Error(`${chunkDir} does not exist: run a production build first`);

const B64 = Object.fromEntries(
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].map((c, i) => [c, i]),
);

/** Decodes one VLQ field list at a time; yields [genCol, src] per segment, line by line. */
function* segments(mappings) {
  let src = 0;
  for (const line of mappings.split(';')) {
    let col = 0;
    const out = [];
    for (const seg of line.split(',')) {
      if (!seg) continue;
      const nums = [];
      let value = 0;
      let shift = 0;
      for (const ch of seg) {
        const d = B64[ch];
        value += (d & 31) << shift;
        if (d & 32) shift += 5;
        else {
          nums.push(value & 1 ? -(value >> 1) : value >> 1);
          value = 0;
          shift = 0;
        }
      }
      col += nums[0];
      if (nums.length > 1) src += nums[1];
      out.push([col, nums.length > 1 ? src : -1]);
    }
    yield out;
  }
}

/** `node_modules/@scope/pkg/..` -> `@scope/pkg` (the innermost); `src/features/x/..` -> `feature:x`; src/core, src/app; else `other`. */
function owner(path) {
  const nm = [...path.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)\//g)];
  if (nm.length) return nm[nm.length - 1][1];
  const f = path.match(/(?:^|\/)src\/features\/([^/]+)\//);
  if (f) return `feature:${f[1]}`;
  const c = path.match(/(?:^|\/)src\/(core|app)\//);
  return c ? `src:${c[1]}` : 'other';
}

const stats = JSON.parse(
  readFileSync(join(dir, '.next/diagnostics/route-bundle-stats.json'), 'utf8'),
).find((r) => r.route === '/');
const initial = new Set(stats.firstLoadChunkPaths.map((p) => p.split('/').pop()));
const loaded = opt('loaded')
  ? new Set(
      JSON.parse(readFileSync(opt('loaded'), 'utf8')).raw[0][0].scriptPaths.map((p) =>
        p.split('/').pop(),
      ),
    )
  : null;

const groups = { initial: new Map(), demand: new Map(), first: new Map() };
const totals = { initial: { raw: 0, gz: 0 }, demand: { raw: 0, gz: 0 }, first: { raw: 0, gz: 0 } };
const bump = (g, name, raw, gz) => {
  const cur = groups[g].get(name) ?? { raw: 0, gz: 0 };
  groups[g].set(name, { raw: cur.raw + raw, gz: cur.gz + gz });
  totals[g].raw += raw;
  totals[g].gz += gz;
};
const chunkRows = []; // [file, raw bytes, up front?, [[owner, bytes], ..]], for --chunks
const sourceBytes = new Map(); // source path -> Map(chunk -> bytes), to find source files shipped in several chunks
let unmapped = 0;
let noMap = 0;
let chunks = 0;
for (const file of readdirSync(chunkDir).filter((f) => f.endsWith('.js'))) {
  const text = readFileSync(join(chunkDir, file), 'utf8');
  const mapName = text.match(/\/\/# sourceMappingURL=(\S+)\s*$/)?.[1];
  const mapFile = mapName ? join(chunkDir, mapName) : '';
  const gz = gzipSync(text).length;
  if (!mapFile || !existsSync(mapFile)) {
    noMap++; // the Turbopack runtime chunk has no map
    unmapped += text.length;
    continue;
  }
  const map = JSON.parse(readFileSync(mapFile, 'utf8'));
  const lines = text.split('\n');
  const perOwner = new Map();
  let li = 0;
  let mapped = 0;
  for (const segs of segments(map.mappings)) {
    const len = lines[li++]?.length ?? 0;
    segs.forEach(([col, src], i) => {
      const end = i + 1 < segs.length ? segs[i + 1][0] : len;
      if (src < 0 || end <= col) return;
      const path = map.sources[src] ?? '';
      const o = owner(path);
      perOwner.set(o, (perOwner.get(o) ?? 0) + (end - col));
      mapped += end - col;
      const per = sourceBytes.get(path) ?? new Map();
      per.set(file, (per.get(file) ?? 0) + (end - col));
      sourceBytes.set(path, per);
    });
  }
  unmapped += Math.max(0, text.length - mapped);
  chunks++;
  chunkRows.push([
    file,
    text.length,
    initial.has(file),
    loaded?.has(file) ?? false,
    [...perOwner].sort((a, b) => b[1] - a[1]).slice(0, 4),
  ]);
  const kind = initial.has(file) ? 'initial' : 'demand';
  for (const [o, raw] of perOwner) {
    const share = (raw / text.length) * gz;
    bump(kind, o, raw, share);
    if (loaded?.has(file)) bump('first', o, raw, share);
  }
}
const dupByOwner = new Map();
let dup = 0;
let dupBytes = 0;
let dupFirst = 0; // repeated bytes among the chunks of the cold first visit
const dupFirstByOwner = new Map();
for (const [path, per] of sourceBytes) {
  if (per.size < 2) continue;
  const sizes = [...per.values()].sort((a, c) => c - a);
  const extra = sizes.slice(1).reduce((a, c) => a + c, 0);
  dup++;
  dupBytes += extra;
  dupByOwner.set(owner(path), (dupByOwner.get(owner(path)) ?? 0) + extra);
  if (loaded) {
    const f = [...per]
      .filter(([c]) => loaded.has(c))
      .map(([, n]) => n)
      .sort((a, c) => c - a)
      .slice(1)
      .reduce((a, c) => a + c, 0);
    dupFirst += f;
    if (f) dupFirstByOwner.set(owner(path), (dupFirstByOwner.get(owner(path)) ?? 0) + f);
  }
}
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const table = (title, m) =>
  [
    `### ${title}`,
    '',
    '| owner | raw | gzip |',
    '|---|---:|---:|',
    ...[...m.entries()]
      .sort((a, b) => b[1].raw - a[1].raw)
      .slice(0, top)
      .map(([n, v]) => `| ${n} | ${kb(v.raw)} | ${kb(v.gz)} |`),
    '',
  ].join('\n');
const sum = (t) => `${kb(t.raw)} raw, ${kb(t.gz)} gzip`;
console.log(
  [
    `## Client JS of ${dir}`,
    '',
    `${chunks} chunks. Up front (HTML scripts of "/"): ${sum(totals.initial)}. On demand: ${sum(totals.demand)}. Unattributed (runtime, glue): ${kb(unmapped)}${noMap ? `, ${noMap} chunk(s) without a map` : ''}.`,
    ...(loaded
      ? [
          `Downloaded by the cold first visit: ${sum(totals.first)}, of which ${kb(dupFirst)} are source files shipped twice (${[
            ...dupFirstByOwner,
          ]
            .sort((a, c) => c[1] - a[1])
            .slice(0, 4)
            .map(([o, n]) => `${o} ${kb(n)}`)
            .join(', ')}).`,
        ]
      : []),
    `Source files present in more than one chunk: ${dup}, ${kb(dupBytes)} of repeated bytes (${[
      ...dupByOwner,
    ]
      .sort((a, c) => c[1] - a[1])
      .slice(0, 5)
      .map(([o, n]) => `${o} ${kb(n)}`)
      .join(', ')}).`,
    '',
    table('Up front, by owner', groups.initial),
    table('On demand, by owner', groups.demand),
    ...(loaded ? [table('Downloaded by the cold first visit, by owner', groups.first)] : []),
  ].join('\n'),
);
if (argv.includes('--chunks')) {
  console.log(
    '\n### Chunks of the cold first visit and of the HTML (file, raw bytes, U = up front, L = loaded by the first visit, top owners)\n',
  );
  for (const [file, raw, up, load, owners] of chunkRows
    .filter((r) => r[2] || r[3])
    .sort((a, b) => b[1] - a[1])) {
    console.log(
      `${String(raw).padStart(8)} ${up ? 'U' : ' '}${load ? 'L' : ' '} ${file}  ${owners.map(([o, n]) => `${o} ${Math.round(n / 1024)}K`).join(', ')}`,
    );
    if (argv.includes('--sources'))
      for (const [path, b] of [...sourceBytes]
        .map(([p, per]) => [p, per.get(file) ?? 0])
        .filter(([, b]) => b > 2048)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8))
        console.log(
          `           ${String(b).padStart(7)}  ${path.replace(/^.*?(node_modules|src)\//, '$1/')}`,
        );
  }
}
if (argv.includes('--dups')) {
  const rows = [...sourceBytes]
    .filter(([, per]) => per.size > 1)
    .map(([path, per]) => [path, per.size, [...per.values()].reduce((a, b) => a + b, 0) - Math.max(...per.values())])
    .sort((a, b) => b[2] - a[2])
    .slice(0, Number(opt('dups', '40')));
  console.log('\n### Most repeated source files (copies, extra bytes beyond the biggest copy)\n');
  if (argv.includes('--json-dups')) writeFileSync(opt('json-dups', 'dups.json'), JSON.stringify([...sourceBytes].filter(([, per]) => per.size > 1).map(([p, per]) => [p, per.size, Math.max(...per.values())])));
  for (const [p, n, extra] of rows) console.log(`${String(extra).padStart(8)}  x${n}  ${p.replace(/^.*?(node_modules|src)\//, '$1/')}`);
}
if (opt('files')) {
  const n = Number(opt('files', '40'));
  const match = opt('match', '');
  const biggest = (inSet) =>
    [...sourceBytes]
      .map(([path, per]) => [
        path,
        [...per].filter(([c]) => inSet(c)).reduce((a, [, b]) => a + b, 0),
      ])
      .filter(([path, b]) => b > 0 && path.includes(match))
      .sort((a, b) => b[1] - a[1])
      .slice(0, n);
  const list = (title, rows) =>
    console.log(
      `\n### ${title}\n\n${rows.map(([p, b]) => `${String(b).padStart(8)}  ${p.replace(/^.*?(node_modules|src)\//, '$1/')}`).join('\n')}`,
    );
  if (loaded)
    list(
      'Biggest source files, cold first visit (raw bytes)',
      biggest((c) => loaded.has(c)),
    );
  list(
    'Biggest source files, up front (raw bytes)',
    biggest((c) => initial.has(c)),
  );
}
if (opt('json')) {
  const obj = (m) =>
    Object.fromEntries(
      [...m.entries()]
        .sort((a, b) => b[1].raw - a[1].raw)
        .map(([k, v]) => [k, { raw: v.raw, gz: Math.round(v.gz) }]),
    );
  writeFileSync(
    opt('json'),
    `${JSON.stringify({ chunks, totals, unmapped, duplicatedSources: dup, duplicatedBytes: dupBytes, duplicatedBytesFirstVisit: dupFirst, initial: obj(groups.initial), demand: obj(groups.demand), firstVisit: obj(groups.first) }, null, 1)}\n`,
  );
}
