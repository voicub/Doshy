import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CACHE_ALLOW,
  INTERVAL_ALLOW,
  LISTENER_ALLOW,
  OBJECT_URL_ALLOW,
  OBSERVER_ALLOW,
  PANEL_STORES,
  WORKER_ALLOW,
} from './lifecycle-allow-list.fixture';

// The lifecycle rule (AGENTS.md, docs/lifecycle-memory.md): a long-lived resource (timer, worker, object URL, observer,
// window or document listener, module-level cache) belongs to the screen that needs it and is released with it. This guard
// makes the rule hard to rot: a file that opens one without being reviewed fails here until it is cleaned up in the same file
// or added to `lifecycle-allow-list.ts` with its reason. The scan is a heuristic over the source text (comments removed), like
// the realtime guard of the sibling project: it proves "reviewed", the lifecycle tests of each store prove "released".

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.d\.ts$/.test(name) ? [path] : [];
  });
}

const COMMENTS = /\/\*[\s\S]*?\*\/|(^|[^:'"`\\])\/\/.*$/gm;
const files = sources(SRC).map((path) => ({
  file: path.slice(ROOT.length + 1),
  text: readFileSync(path, 'utf8').replace(COMMENTS, '$1'),
}));
const count = (text: string, pattern: RegExp): number => text.match(pattern)?.length ?? 0;
const callers = (pattern: RegExp) =>
  files.filter(({ text }) => pattern.test(text)).map(({ file }) => file);
const notListed = (found: string[], allow: Readonly<Record<string, string>>) =>
  found.filter((file) => !(file in allow));
const stale = (allow: Readonly<Record<string, string>>, found: string[]) =>
  Object.keys(allow).filter((file) => !found.includes(file));

// a call, not a method named setInterval (`setInterval(ms: number)`)
const INTERVAL = /(?<![\w.])setInterval\((?!\s*\w+\s*:)|\b(?:window|globalThis)\.setInterval\(/;
const WORKER = /\bnew (Shared)?Worker\(/;
const OBJECT_URL = /\bURL\.createObjectURL\(/;
const OBSERVER = /\bnew (Resize|Intersection|Mutation|Performance)Observer\(/;
const GLOBAL_ADD = /\b(window|document)\.addEventListener\(/g;
const GLOBAL_REMOVE = /\b(window|document)\.removeEventListener\(/g;
const MODULE_CACHE = /^(?:export\s+)?(?:const|let)\s+\w+\s*(?::[^=\n]+)?=\s*new (?:Map|Set)(?:<[^()]*>)?\(\)/gm;

describe('lifecycle rule: timers, workers, object URLs, observers', () => {
  it('calls setInterval only from reviewed files', () => {
    const found = callers(INTERVAL);
    expect(notListed(found, INTERVAL_ALLOW)).toEqual([]);
    expect(stale(INTERVAL_ALLOW, found)).toEqual([]);
  });

  it('every reviewed setInterval file also clears it, or says why it does not', () => {
    const missing = files.filter(
      ({ file, text }) =>
        INTERVAL.test(text) &&
        !/\bclearInterval\(|\bstop\w*\(|\bunsub\w*\(/.test(text) &&
        !INTERVAL_ALLOW[file]?.startsWith('no clear:'),
    );
    expect(missing.map(({ file }) => file)).toEqual([]);
  });

  it('creates a Worker only from reviewed files', () => {
    const found = callers(WORKER);
    expect(notListed(found, WORKER_ALLOW)).toEqual([]);
    expect(stale(WORKER_ALLOW, found)).toEqual([]);
  });

  it('creates object URLs only in files that revoke them, or reviewed ones', () => {
    const found = callers(OBJECT_URL);
    const revokes = (file: string) =>
      /\bURL\.revokeObjectURL\(/.test(files.find((f) => f.file === file)?.text ?? '');
    const bad = found.filter((file) => !revokes(file) && !(file in OBJECT_URL_ALLOW));
    expect(bad).toEqual([]);
    expect(stale(OBJECT_URL_ALLOW, found)).toEqual([]);
  });

  it('creates observers only in files that disconnect them, or reviewed ones', () => {
    const found = callers(OBSERVER);
    const disconnects = (file: string) =>
      /\.disconnect\(\)/.test(files.find((f) => f.file === file)?.text ?? '');
    const bad = found.filter((file) => !disconnects(file) && !(file in OBSERVER_ALLOW));
    expect(bad).toEqual([]);
    expect(stale(OBSERVER_ALLOW, found)).toEqual([]);
  });
});

describe('lifecycle rule: global listeners and caches', () => {
  it('adds window and document listeners only with a removal in the same file, or reviewed', () => {
    const unbalanced = files
      .filter(({ text }) => count(text, GLOBAL_ADD) > count(text, GLOBAL_REMOVE))
      .map(({ file }) => file);
    expect(notListed(unbalanced, LISTENER_ALLOW)).toEqual([]);
    expect(stale(LISTENER_ALLOW, unbalanced)).toEqual([]);
  });

  it('keeps module level Map and Set caches reviewed (a cap or a release is visible in the file)', () => {
    const BOUNDED = /\.clear\(\)|\b(MAX|CAP|LIMIT|BUDGET|TTL)\w*|createLru|lruCache|expiringMap|evict/;
    const holders = files
      .filter(({ text }) => count(text, MODULE_CACHE) > 0 && !BOUNDED.test(text))
      .map(({ file }) => file);
    expect(notListed(holders, CACHE_ALLOW)).toEqual([]);
    expect(stale(CACHE_ALLOW, holders)).toEqual([]);
  });
});

describe('lifecycle rule: panel scoped stores keep their destroy', () => {
  it.each(Object.entries(PANEL_STORES))('%s exposes %s', (file, method) => {
    const text = files.find((f) => f.file === file)?.text;
    expect(text, `${file} must exist`).toBeDefined();
    expect(text).toMatch(new RegExp(`function\\s+${method}\\b|\\b${method}\\s*[:=(]`));
  });
});
