#!/usr/bin/env node
// Doc path check: every repo path a doc or a code comment names must exist. Part of `npm test`.
//   node scripts/arch/check-docs.mjs [files...]
// Scope: docs/**/*.md (not docs/cars-reference), README.md, AGENTS.md, CONTRIBUTING.md (backticked paths), and the comments of src/ and test/.
// A path starts with src/, test/, scripts/, docs/, public/ or custom_components/. Paths with a glob (*), a placeholder (<x>, {a,b}, ...)
// or a line number are checked up to that part or skipped. The folders deleted by the migration (src/lib, src/components, test/lib,
// test/components, bare lib/ and components/) are always an error. Add `check-docs:ignore` to a line to exempt sample text.
import { existsSync } from 'node:fs';
import { listFiles, read } from './lib/repo.mjs';

const ROOTS = '(?:src|test|scripts|docs|public|custom_components)';
const PATH = new RegExp(`(?<![\\w./@-])${ROOTS}/[^\\s\`'"()<>{}|,;]*`, 'g');
const DELETED = /(?<![\w./@-])(?:(?:src|test)\/)?(?:lib|components)\/[\w.@[-]+/g;
const DELETED_ONE = /^(?:(?:src|test)\/)?(?:lib|components)\//;
const EXT = ['.ts', '.tsx', '.mjs', '.css', '.json'];
const SKIP = /^docs\/cars-reference\//;

const isDoc = (f) => /^docs\/.+\.md$/.test(f) || /^(README|AGENTS|CONTRIBUTING)\.md$/.test(f);
const isCodeFile = (f) => /^(src|test)\/.+\.(ts|tsx|mjs|css)$/.test(f);

/** The text of a line that a path may be read from: backtick spans in docs, comment text in code. */
function spansOf(file, line, state) {
  if (isDoc(file)) return [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
  const out = [];
  const open = line.indexOf('/*');
  const close = line.indexOf('*/');
  if (state.block) {
    out.push(close >= 0 ? line.slice(0, close) : line);
    if (close >= 0) state.block = false;
  } else if (open >= 0) {
    out.push(close > open ? line.slice(open, close) : line.slice(open));
    if (close < open) state.block = true;
  }
  const slashes = line.search(/(^|[^:])\/\/\s/);
  if (slashes >= 0) out.push(line.slice(slashes));
  return out;
}

function clean(raw) {
  return raw
    .replace(/[.:]+$/, '')
    .replace(/[:#]\d.*$/, '')
    .replace(/#.*$/, '');
}

/** [line, message] for every stale path in one file. `exists` is injectable for tests. */
export function problemsIn(file, text, exists = existsSync) {
  const out = [];
  const state = { block: false };
  text.split('\n').forEach((line, i) => {
    if (line.includes('check-docs:ignore')) return;
    for (const span of spansOf(file, line, state)) {
      for (const m of span.matchAll(DELETED))
        out.push([
          i + 1,
          `deleted folder: "${m[0]}" (the code lives under src/features, src/core or src/app now)`,
        ]);
      for (const m of span.matchAll(PATH)) {
        const path = clean(m[0]);
        const rest = span.slice(m.index + m[0].length);
        if (path.includes('*') || path.includes('...') || /^[{<*]/.test(rest)) continue;
        if (SKIP.test(path) || DELETED_ONE.test(path)) continue;
        if (!exists(path) && !EXT.some((e) => exists(path + e)))
          out.push([i + 1, `path does not exist: "${path}"`]);
      }
    }
  });
  return out;
}

function targets(args) {
  if (args.length) return args;
  return listFiles().filter((f) => !SKIP.test(f) && (isDoc(f) || isCodeFile(f)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const file of targets(process.argv.slice(2))) {
    let text;
    try {
      text = read(file);
    } catch {
      continue;
    }
    for (const [line, msg] of problemsIn(file, text)) {
      console.log(`${file}:${line}: ${msg}`);
      bad++;
    }
  }
  if (bad) {
    console.log(
      `\n${bad} stale path${bad === 1 ? '' : 's'}: fix the doc or comment (never the check).`,
    );
    process.exit(1);
  }
  console.log('doc paths: ok');
}
