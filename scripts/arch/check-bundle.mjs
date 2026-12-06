#!/usr/bin/env node
// Bundle budget: measures the client JS and CSS of a production build (`npm run build`) and fails when a number is over its budget in scripts/arch/bundle-budget.json.
//   node scripts/arch/check-bundle.mjs [--dir <checkout>] [--update] [--require] [--json]
//   npm run check:bundle
// No production build, or one older than the sources: the check says so and passes (`--require` makes both a failure). `--update` rewrites the budgets from the
// build (measured value plus 3 percent): do it in the commit that deliberately grows or shrinks the bundle, and say why in the message. docs/performance-load.md has the numbers and the method.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { listFiles } from './lib/repo.mjs';

const BUDGET_FILE = join(fileURLToPath(new URL('.', import.meta.url)), 'bundle-budget.json');
const HEADROOM = 1.03;

const gz = (file) => gzipSync(readFileSync(file)).length;

/** The numbers of one build: the page's first load (the scripts its HTML names), all static JS, CSS, chunk count and the biggest chunk. */
export function measureBuild(dir) {
  const chunks = join(dir, '.next/static/chunks');
  const files = readdirSync(chunks).filter((f) => f.endsWith('.js'));
  const sizes = files.map((f) => statSync(join(chunks, f)).size);
  const css = readdirSync(chunks)
    .filter((f) => f.endsWith('.css'))
    .reduce((n, f) => n + statSync(join(chunks, f)).size, 0);
  const stats = JSON.parse(
    readFileSync(join(dir, '.next/diagnostics/route-bundle-stats.json'), 'utf8'),
  ).find((r) => r.route === '/');
  const first = stats.firstLoadChunkPaths.map((p) => join(dir, p));
  return {
    firstLoadJsBytes: stats.firstLoadUncompressedJsBytes,
    firstLoadJsGzipBytes: first.reduce((n, f) => n + gz(f), 0),
    staticJsBytes: sizes.reduce((a, b) => a + b, 0),
    staticJsGzipBytes: files.reduce((n, f) => n + gz(join(chunks, f)), 0),
    largestChunkBytes: Math.max(...sizes),
    cssBytes: css,
    chunkCount: files.length,
  };
}

/** One row per budgeted metric: `over` is true when the build is bigger than the budget. */
export function compare(measured, budget) {
  return Object.keys(budget).map((metric) => ({
    metric,
    value: measured[metric],
    limit: budget[metric],
    over: measured[metric] > budget[metric],
  }));
}

/** Newest modification time of a source file (git's file list: tracked and new, never ignored). */
function newestSource(dir) {
  return Math.max(
    ...listFiles(dir)
      .filter(
        (f) =>
          (/^(src|public)\//.test(f) || f === 'next.config.ts' || f === 'package.json') &&
          existsSync(join(dir, f)),
      )
      .map((f) => statSync(join(dir, f)).mtimeMs),
  );
}

function main() {
  const argv = process.argv.slice(2);
  const dir = resolve(argv.includes('--dir') ? argv[argv.indexOf('--dir') + 1] : '.');
  const strict = argv.includes('--require');
  const idFile = join(dir, '.next/BUILD_ID');
  const skip = (why) => {
    console.log(`bundle budget skipped: ${why}`);
    process.exit(strict ? 1 : 0);
  };
  if (!existsSync(idFile) || !existsSync(join(dir, '.next/diagnostics/route-bundle-stats.json')))
    skip('no production build (npm run build)');
  if (statSync(idFile).mtimeMs < newestSource(dir))
    skip('the build is older than the sources (npm run build)');
  const measured = measureBuild(dir);
  if (argv.includes('--update')) {
    const next = Object.fromEntries(
      Object.entries(measured).map(([k, v]) => [k, Math.ceil(v * HEADROOM)]),
    );
    writeFileSync(BUDGET_FILE, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`budgets written to ${BUDGET_FILE}`);
    return;
  }
  const rows = compare(measured, JSON.parse(readFileSync(BUDGET_FILE, 'utf8')));
  if (argv.includes('--json')) console.log(JSON.stringify({ measured, rows }, null, 2));
  for (const r of rows)
    console.log(`${r.over ? 'OVER' : 'ok  '} ${r.metric}: ${r.value} (budget ${r.limit})`);
  if (rows.some((r) => r.over)) {
    console.log(
      'over budget: shrink the bundle (docs/performance-load.md), or raise the budget on purpose with --update and explain it in the commit',
    );
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
