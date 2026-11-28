#!/usr/bin/env node
// Moves files and rewrites every reference to them.
//   node scripts/arch/move.mjs <map.json> [--dry] [--check] [--status] [--normalize] [--no-derived]
//   node scripts/arch/move.mjs --feature <name> ...   the map is that feature's rows of docs/architecture/feature-map.json
//   map.json: { "src/lib/old.ts": "src/features/f/domain/new.utils.ts", ... }
// What it does, atomically under an exclusive lock (.arch-lock, other agents wait up to 5 minutes):
//   - renames each file with `git mv`, plus its colocated .css and its mirrored test/fake/fixture/harness files
//     (test/<path minus src/>/<name>.test.ts and friends) unless the map already lists them or --no-derived;
//   - rewrites every import, export, dynamic import, `import('...')` type, require, vi.mock and
//     `new URL('./x', import.meta.url)` specifier in src/, test/ and scripts/ (relative, alias, extension and index
//     variants, css and json) to the canonical form: `./x` inside the folder, else `@/...` or `@test/...`, no .ts;
//   - rewrites CSS `@import`, and the old full path wherever it is written (docs, comments, strings);
//   - --normalize rewrites every specifier of the repo to the canonical form (no map needed);
//   - refuses a missing source, a target that exists, two sources with one target and cycles of renames;
//   - is idempotent: a move whose source is gone and target exists is skipped;
//   - --check runs the typecheck afterwards; --status rewrites the table of docs/architecture.md; --dry only prints the plan.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { withLock } from './lib/lock.mjs';
import { isCode, isCss, isText, listFiles, read } from './lib/repo.mjs';
import {
  applyEdits,
  canonicalSpecifier,
  resolveSpecifier,
  scanCssImports,
  scanSpecifiers,
} from './lib/specifiers.mjs';

const MIRROR_SUFFIXES = ['.test.ts', '.fake.ts', '.fixture.ts', '.harness.ts'];

function fail(msg) {
  throw new Error(msg);
}

const stripExt = (p) => p.replace(/\.(tsx?|css|mjs)$/, '');

/** The derived moves of one pair: colocated css and mirrored test files. */
function derivedMoves(from, to, files, explicit) {
  const out = [];
  const add = (a, b) => {
    if (files.has(a) && !explicit.has(a)) out.push([a, b]);
  };
  if (/\.tsx?$/.test(from) && !/\.test\.ts$/.test(from)) {
    add(`${stripExt(from)}.css`, `${stripExt(to)}.css`);
    if (from.startsWith('src/') && to.startsWith('src/')) {
      const a = `test/${stripExt(from).slice(4)}`;
      const b = `test/${stripExt(to).slice(4)}`;
      for (const s of MIRROR_SUFFIXES) add(a + s, b + s);
    }
  }
  return out;
}

function planMoves(rawMap, files, derived) {
  const explicit = new Map(Object.entries(rawMap));
  const moves = new Map();
  const skipped = [];
  const consider = (from, to) => {
    if (!files.has(from)) {
      if (files.has(to)) return skipped.push(from);
      fail(`source does not exist and target does not either: ${from}`);
    }
    if (from === to) return;
    moves.set(from, to);
  };
  for (const [from, to] of explicit) consider(from, to);
  if (derived)
    for (const [from, to] of [...explicit])
      for (const [a, b] of derivedMoves(from, to, files, explicit))
        if (!moves.has(a)) consider(a, b);
  // validation
  const seen = new Map();
  for (const [from, to] of moves) {
    if (seen.has(to)) fail(`collision: ${seen.get(to)} and ${from} both go to ${to}`);
    seen.set(to, from);
    if (files.has(to) && !moves.has(to)) fail(`target exists: ${to} (from ${from})`);
  }
  for (const start of moves.keys()) {
    let cur = start;
    const trail = new Set();
    while (moves.has(cur)) {
      if (trail.has(cur)) fail(`cycle of renames through ${cur}`);
      trail.add(cur);
      cur = moves.get(cur);
    }
  }
  return { moves, skipped };
}

function computeRewrites(files, moves, normalize) {
  const changed = new Map(); // original path -> new text
  let specifierEdits = 0;
  const oldPaths = [...moves.keys()].sort((a, b) => b.length - a.length);
  for (const file of files) {
    if (!isText(file)) continue;
    let text = read(file);
    const original = text;
    const newPath = moves.get(file) ?? file;
    const edits = [];
    if (isCode(file) || isCss(file)) {
      const found = isCode(file) ? scanSpecifiers(file, text) : scanCssImports(text);
      for (const s of found) {
        const target = resolveSpecifier(file, s.spec, files, s.kind);
        if (!target) continue;
        const newTarget = moves.get(target) ?? target;
        if (!normalize && newTarget === target && newPath === file) continue;
        const next =
          isCss(file) && !isCode(file)
            ? path.posix.relative(path.posix.dirname(newPath), newTarget)
            : canonicalSpecifier(newPath, newTarget, s.kind);
        const rel = isCss(file) && !next.startsWith('.') ? `./${next}` : next;
        if (rel !== s.spec) edits.push({ start: s.start, end: s.end, text: rel });
      }
      specifierEdits += edits.length;
      text = applyEdits(text, edits);
    }
    // full old paths written out (docs, comments, strings)
    for (const from of oldPaths) {
      if (!text.includes(from)) continue;
      const rx = new RegExp(
        `(?<![A-Za-z0-9_./-])${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_-]|\\.[A-Za-z0-9])`,
        'g',
      );
      text = text.replace(rx, moves.get(from));
    }
    if (text !== original) changed.set(file, text);
  }
  return { changed, specifierEdits };
}

function orderMoves(moves) {
  const pending = new Map(moves);
  const order = [];
  while (pending.size) {
    const sources = new Set(pending.keys());
    const ready = [...pending].filter(([, to]) => !sources.has(to));
    for (const [from, to] of ready) {
      order.push([from, to]);
      pending.delete(from);
    }
  }
  return order;
}

function gitMv(from, to) {
  mkdirSync(path.dirname(to), { recursive: true });
  const tracked =
    spawnSync('git', ['ls-files', '--error-unmatch', from], { stdio: 'ignore' }).status === 0;
  if (tracked) execFileSync('git', ['mv', from, to]);
  else renameSync(from, to);
}

async function main() {
  const args = process.argv.slice(2);
  const featureAt = args.indexOf('--feature');
  const feature = featureAt >= 0 ? args[featureAt + 1] : null;
  const rest = args.filter((_, i) => !feature || (i !== featureAt && i !== featureAt + 1));
  const flags = new Set(rest.filter((a) => a.startsWith('--')));
  const mapFile = rest.find((a) => !a.startsWith('--'));
  const normalize = flags.has('--normalize');
  if (!mapFile && !normalize && !feature)
    fail(
      'usage: move.mjs <map.json> | --feature <name> [--dry] [--check] [--status] [--normalize] [--no-derived]',
    );
  let rawMap = mapFile ? JSON.parse(readFileSync(mapFile, 'utf8')) : {};
  if (feature) {
    const rows = JSON.parse(readFileSync('docs/architecture/feature-map.json', 'utf8'));
    rawMap = Object.fromEntries(
      Object.entries(rows)
        .filter(([, r]) => r.feature === feature && r.layer !== 'shell')
        .map(([from, r]) => [from, r.newPath]),
    );
    if (!Object.keys(rawMap).length) fail(`no rows for feature "${feature}" in the feature map`);
  }
  const dry = flags.has('--dry');

  await withLock(async () => {
    const files = new Set(listFiles());
    const { moves, skipped } = planMoves(rawMap, files, !flags.has('--no-derived'));
    const { changed, specifierEdits } = computeRewrites(files, moves, normalize);
    console.log(
      `move: ${moves.size} file(s) to move, ${skipped.length} already moved, ${changed.size} file(s) rewritten (${specifierEdits} specifiers)`,
    );
    if (dry) {
      for (const [from, to] of moves) console.log(`  ${from} -> ${to}`);
      return;
    }
    for (const [from, to] of orderMoves(moves)) gitMv(from, to);
    for (const [file, text] of changed) writeFileSync(moves.get(file) ?? file, text);
    if (flags.has('--status'))
      spawnSync('node', ['scripts/arch/status.mjs', '--write'], { stdio: 'inherit' });
    if (flags.has('--check')) {
      const r = spawnSync('node', ['node_modules/typescript7/bin/tsc', '--noEmit'], {
        stdio: 'inherit',
      });
      if (r.status !== 0) fail('typecheck failed after the move');
      console.log('move: typecheck ok');
    }
  });
}

main().catch((e) => {
  console.error(`move: ${e.message}`);
  process.exitCode = 1;
});
