#!/usr/bin/env node
// Summarise V8 .cpuprofile files (written by `node --cpu-prof`, or by `server-bench.mjs --cpu-prof <dir>`): self time per function and per category.
//   node scripts/perf/cpu-profile-summary.mjs <dir or file.cpuprofile> [--top 25]
// The profile of the server process is the biggest file. Dependency free. See docs/performance-server.md.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const target = process.argv[2];
const topArg = process.argv.indexOf('--top');
const top = topArg > 0 ? Number(process.argv[topArg + 1]) : 25;
if (!target) {
  console.error('usage: cpu-profile-summary.mjs <dir or file.cpuprofile> [--top N]');
  process.exit(2);
}
const files = statSync(target).isDirectory()
  ? readdirSync(target)
      .filter((f) => f.endsWith('.cpuprofile'))
      .map((f) => join(target, f))
  : [target];
const biggest = files.map((f) => [f, statSync(f).size]).sort((a, b) => b[1] - a[1])[0]?.[0];
if (!biggest) {
  console.error('no .cpuprofile found');
  process.exit(1);
}

const CATEGORIES = [
  ['gzip / zlib', (f) => /zlib|node:internal\/streams.*zlib/.test(f.url) || f.name === 'Zlib'],
  ['JSON.parse', (f) => f.name === 'parse' && !f.url],
  ['JSON.stringify', (f) => f.name === 'stringify' && !f.url],
  ['SQLite', (f) => /node:sqlite|sqlite/.test(f.url)],
  ['crypto (hash)', (f) => /crypto/.test(f.url)],
  ['GC', (f) => f.name === '(garbage collector)'],
  ['idle', (f) => f.name === '(idle)'],
  ['Next.js and node internals', (f) => /node_modules\/next|node:|next\/dist/.test(f.url)],
  ['app code (.next/server chunks)', (f) => /\.next\/server/.test(f.url)],
];

const profile = JSON.parse(readFileSync(biggest, 'utf8'));
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const self = new Map();
profile.samples.forEach((id, i) =>
  self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)),
);
const perFn = new Map();
const perCat = new Map();
let total = 0;
for (const [id, us] of self) {
  const f = byId.get(id).callFrame;
  const frame = { name: f.functionName || '(anonymous)', url: f.url.replace(/^file:\/\//, '') };
  const key = `${frame.name} ${frame.url.split('/').slice(-3).join('/')}:${f.lineNumber + 1}`;
  perFn.set(key, (perFn.get(key) ?? 0) + us);
  const cat = CATEGORIES.find(([, test]) => test(frame))?.[0] ?? 'other';
  perCat.set(cat, (perCat.get(cat) ?? 0) + us);
  total += us;
}
const ms = (us) => (us / 1000).toFixed(0).padStart(8);
const idle = perCat.get('idle') ?? 0;
console.log(
  `${biggest}: ${(total / 1e6).toFixed(1)} s sampled, ${((total - idle) / 1e6).toFixed(2)} s busy (not idle)`,
);
console.log('\nself time by category (ms, % of busy)');
for (const [cat, us] of [...perCat].filter(([c]) => c !== 'idle').sort((a, b) => b[1] - a[1]))
  console.log(ms(us), `${((us / (total - idle)) * 100).toFixed(1).padStart(5)}%`, cat);
console.log(`\ntop ${top} functions by self time (ms)`);
for (const [key, us] of [...perFn]
  .filter(([k]) => !k.startsWith('(idle)'))
  .sort((a, b) => b[1] - a[1])
  .slice(0, top))
  console.log(ms(us), key);
