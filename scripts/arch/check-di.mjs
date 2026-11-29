#!/usr/bin/env node
// DI composition check: the container is lazy (src/core/di/container.ts), so a feature module only exists once something imports it. This keeps the imports honest:
//   1. a file that resolves a feature symbol (`getInjection(X_TYPES.Y)`) imports the module that binds it (`<feature>.module` for the browser,
//      `<feature>.server.module` next to `container.server`); the core modules and the homes module are loaded with the container and need no import;
//   2. a module imports the module of every other feature whose symbol one of its classes injects (`@inject(X_TYPES.Y)`).
// Part of `npm test`. `node scripts/arch/check-di.mjs` prints the problems and exits 1.
import { listFiles, read } from './lib/repo.mjs';

const KEY = /\b([A-Z]+(?:_[A-Z]+)*_TYPES)\.(\w+)/g;
const BIND = /\bbind(?:<[^()]*>)?\(\s*([A-Z]+(?:_[A-Z]+)*_TYPES)\.(\w+)\s*\)/g;
const INJECT = /@(?:inject|multiInject)\(\s*([A-Z]+(?:_[A-Z]+)*_TYPES)\.(\w+)\s*\)/g;
const IMPORT = /^import\s+(?:type\s+)?(?:[^;]*?from\s+)?'([^']+)';/gm;

const isModule = (f) => /\.module\.ts$/.test(f);
const isServerModule = (f) =>
  /\.server\.module\.ts$/.test(f) || /^src\/core\/services\/(db|http|home-assistant)\//.test(f);
/** Loaded with the container itself (the logger, the home scope) or with `container.server.ts` (core services and what features plug into the database): no import needed. */
const isBase = (f) =>
  /^src\/core\/services\//.test(f) ||
  /-db\.module\.ts$/.test(f) ||
  f === 'src/features/homes/domain/homes.module.ts';

const keys = (text, re) => [...text.matchAll(re)].map((m) => `${m[1]}.${m[2]}`);
const importsOf = (text) => [...text.matchAll(IMPORT)].map((m) => m[1]);
const stem = (p) => p.replace(/\.tsx?$/, '');

/** Resolves an import specifier written in `from` to a repo path without extension (`@/x` is `src/x`, `./x` is beside `from`). */
function resolve(from, spec) {
  if (spec.startsWith('@/')) return `src/${spec.slice(2)}`;
  if (spec.startsWith('./')) return `${from.slice(0, from.lastIndexOf('/'))}/${spec.slice(2)}`;
  return null;
}

/** `sources`: repo path to file text for everything under src. Returns [file, message] pairs. */
export function diProblems(sources) {
  const files = Object.keys(sources).filter((f) => /^src\/.*\.tsx?$/.test(f));
  const bound = new Map(); // 'X_TYPES.Y' -> module files that bind it
  for (const f of files.filter(isModule))
    for (const k of keys(sources[f], BIND)) bound.set(k, [...(bound.get(k) ?? []), f]);
  const out = [];

  for (const f of files) {
    if (f.startsWith('src/core/di/')) continue;
    const text = sources[f];
    const imports = new Set(
      importsOf(text)
        .map((s) => resolve(f, s))
        .filter(Boolean),
    );
    if (isModule(f)) {
      const mine = new Set(keys(text, BIND));
      for (const cls of [...imports].filter((i) => /\/(data|application)\//.test(i))) {
        const classText = sources[`${cls}.ts`] ?? sources[`${cls}.tsx`];
        if (!classText) continue;
        for (const k of keys(classText, INJECT)) {
          const owners = bound.get(k) ?? [];
          const ok = mine.has(k) || owners.some((o) => isBase(o) || imports.has(stem(o)));
          if (owners.length && !ok)
            out.push([f, `${cls.split('/').pop()} injects ${k}: import ${stem(owners[0])} here`]);
        }
      }
      continue;
    }
    const server = imports.has('src/core/di/container.server');
    if (!server && !imports.has('src/core/di/container')) continue;
    for (const k of new Set(keys(text, KEY))) {
      const owners = (bound.get(k) ?? []).filter((o) => isServerModule(o) === server);
      if (owners.length && !owners.some((o) => isBase(o) || imports.has(stem(o))))
        out.push([f, `uses ${k}: import ${stem(owners[0])}`]);
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sources = {};
  for (const f of listFiles().filter((p) => /^src\/.*\.tsx?$/.test(p))) sources[f] = read(f);
  const problems = diProblems(sources);
  for (const [file, message] of problems) console.log(`${file}: ${message}`);
  console.log(problems.length ? `\n${problems.length} DI import problem(s)` : 'DI imports ok');
  process.exit(problems.length ? 1 : 0);
}
