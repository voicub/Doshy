#!/usr/bin/env node
// Generates a DRAFT docs/architecture/feature-map.json for every file under src/lib, src/components and src/app/api:
//   { "src/features/mobile/domain/mobile-cards.utils.ts": { feature, layer, newPath, confidence, usedBy, reason } }
// Signals, in order: the filename rules (scripts/arch/features.mjs), the docs (a file a feature's doc names in
// backticks), then the import graph (a file nobody names belongs to the feature that uses it). `confidence` is
// high (precise rule), medium (directory rule, doc or graph with a clear majority) or low (guess).
// Waves review and fix the rows of their features, then feed them to move.mjs.
//   node scripts/arch/feature-map.mjs [--write]   (prints a summary; --write replaces the JSON, keeping rows marked "reviewed": true)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { CORE_RULES, DOC_FEATURE, FEATURES, RULES } from './features.mjs';
import { listFiles, read } from './lib/repo.mjs';
import { resolveSpecifier, scanSpecifiers } from './lib/specifiers.mjs';

const OUT = 'docs/architecture/feature-map.json';
const SCOPE = /^src\/(lib|components|app\/api|app\/m|app\/view|app\/[a-z-]+\.(css|ts|tsx))/;
const kebab = (s) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/\./g, '-')
    .toLowerCase();

const files = listFiles().filter(
  (f) => SCOPE.test(f) && !/\.test\.ts$/.test(f) && !f.endsWith('.d.ts'),
);
const fileSet = new Set(listFiles());

// ---- import graph (sources only)
const imports = new Map(); // file -> Set(file)
const importers = new Map(); // file -> Set(file)
for (const f of files.filter((f) => /\.(ts|tsx)$/.test(f))) {
  const set = new Set();
  for (const s of scanSpecifiers(f, read(f))) {
    const target = resolveSpecifier(f, s.spec, fileSet);
    if (target && target !== f && /^src\//.test(target)) set.add(target);
  }
  imports.set(f, set);
  for (const t of set) (importers.get(t) ?? importers.set(t, new Set()).get(t)).add(f);
}
// imports of the files outside the scope (the rest of src) count as importers too
for (const f of listFiles().filter(
  (f) => /^src\/.*\.(ts|tsx)$/.test(f) && !imports.has(f) && !/\.test\.ts$/.test(f),
)) {
  for (const s of scanSpecifiers(f, read(f))) {
    const target = resolveSpecifier(f, s.spec, fileSet);
    if (target) (importers.get(target) ?? importers.set(target, new Set()).get(target)).add(f);
  }
}

// ---- docs signal
const docOwner = new Map(); // file -> feature
for (const d of listFiles().filter((f) => /^docs\/[^/]+\.md$/.test(f))) {
  const feature = DOC_FEATURE[path.basename(d, '.md')];
  if (!feature) continue;
  for (const m of read(d).matchAll(/`(src\/[A-Za-z0-9_./\[\]-]+\.(?:ts|tsx|css))`/g))
    if (!docOwner.has(m[1])) docOwner.set(m[1], feature);
}

// ---- assignment
const assigned = new Map(); // file -> { feature | 'core', kind?, confidence, reason }
const kebabPath = (f) =>
  f
    .slice(4)
    .replace(/\.(tsx?|css|json|mjs)$/, '')
    .split('/')
    .map(kebab)
    .join('/');
for (const f of files) {
  const p = kebabPath(f);
  const rule = RULES.find((r) => r.rx.test(p));
  if (rule) {
    const broad =
      /^\^components\\\/(scene|mobile)\\\/$/.test(rule.rx.source) ||
      rule.rx.source.startsWith('^components\\/scene\\/$');
    assigned.set(f, {
      feature: rule.feature,
      confidence: broad ? 'medium' : 'high',
      reason: 'name rule',
    });
    continue;
  }
  const core = CORE_RULES.find((r) => r.rx.test(p));
  if (core)
    assigned.set(f, { feature: 'core', kind: core.kind, confidence: 'high', reason: 'core rule' });
}
for (const f of files) {
  if (assigned.has(f)) continue;
  if (docOwner.has(f))
    assigned.set(f, {
      feature: docOwner.get(f),
      confidence: 'medium',
      reason: 'named by its feature doc',
    });
}
// graph passes: a file nobody named goes where its neighbours are
for (let pass = 0; pass < 4; pass++) {
  let progress = false;
  for (const f of files) {
    if (assigned.has(f)) continue;
    const weight = new Map();
    for (const n of [...(imports.get(f) ?? []), ...(importers.get(f) ?? [])]) {
      const a = assigned.get(n);
      if (a && a.feature !== 'core') weight.set(a.feature, (weight.get(a.feature) ?? 0) + 1);
    }
    const total = [...weight.values()].reduce((a, b) => a + b, 0);
    if (!total) continue;
    const [best, count] = [...weight].sort((a, b) => b[1] - a[1])[0];
    assigned.set(f, {
      feature: best,
      confidence: count / total > 0.7 && total > 1 ? 'medium' : 'low',
      reason: `import graph (${count}/${total} neighbours)`,
    });
    progress = true;
  }
  if (!progress) break;
}
for (const f of files)
  if (!assigned.has(f))
    assigned.set(f, {
      feature: 'core',
      kind: guessCoreKind(f),
      confidence: 'low',
      reason: 'no signal',
    });

function guessCoreKind(f) {
  if (f.startsWith('src/components/')) return 'components/ui';
  if (f.startsWith('src/lib/server/')) return 'services';
  return 'lib';
}

// ---- layer and role
const featureOfFile = (f) => assigned.get(f)?.feature;
function classify(f, text) {
  const base = path.basename(f).replace(/\.(tsx?|css|json)$/, '');
  if (f.startsWith('src/app/api/')) return { layer: 'shell', role: null };
  if (f.startsWith('src/app/') && /^src\/app\/(m|view)\//.test(f))
    return { layer: 'shell', role: null };
  if (f.endsWith('.css')) return { layer: 'presentation', role: null };
  if (f.endsWith('.json')) return { layer: 'domain', role: null };
  const isTsx = f.endsWith('.tsx');
  const reactish =
    /from ['"](react|react-dom|@react-three\/[a-z-]+|three)['"]|from ['"]three\//.test(text);
  const hasZustand = /from ['"]zustand/.test(text);
  const node = /from ['"]node:/.test(text);
  const fetches = /\bfetch\(|\bhaFetch\(|EventSource\(/.test(text);
  const inLibServer = f.startsWith('src/lib/server/') || f.startsWith('src/lib/db/');
  if (hasZustand || /(^|[a-z])Store$|^store$/.test(base))
    return { layer: 'application', role: 'store' };
  if (/^use[A-Z]/.test(base)) return { layer: 'application', role: 'hook' };
  if (isTsx)
    return {
      layer: 'presentation',
      role: /Screen$|Modal$|Form$|Sheet$/.test(base)
        ? base.match(/(Screen|Modal|Form|Sheet)$/)[1].toLowerCase()
        : null,
    };
  if (inLibServer || node)
    return {
      layer: 'data',
      role: f.startsWith('src/lib/db/')
        ? 'repository'
        : /(^|\/)ha[A-Z]/.test(f)
          ? 'gateway'
          : 'service',
    };
  if (fetches || /(Client|Api)$/.test(base)) return { layer: 'data', role: 'repository' };
  if (f.startsWith('src/components/') && reactish) return { layer: 'presentation', role: null };
  const typesOnly =
    !/\bexport\s+(async\s+)?(function|class)\b|=>|\bexport\s+const\s+[A-Za-z_]+\s*=\s*(?!\[|\{|["'`\d])/.test(
      text,
    );
  const noValues = !/\bexport\s+(async\s+)?(function|class|const|let|enum)\b/.test(text);
  if (noValues) return { layer: 'domain', role: 'model' };
  return { layer: 'domain', role: typesOnly ? 'constants' : 'utils' };
}

function newPathOf(f, a, c) {
  const ext = path.extname(f);
  let base = kebab(path.basename(f, ext));
  if (c.role === 'store')
    base = base.replace(/-?store$/, '') || (a.feature === 'core' ? 'app' : a.feature);
  if (a.feature === 'core') {
    const dirs = f
      .replace(/^src\/(lib|components\/ui|components|app)\//, '')
      .split('/')
      .slice(0, -1)
      .map(kebab);
    const prefix = a.kind === 'app' ? 'src/app' : `src/core/${a.kind}`;
    if (ext === '.tsx' || ext === '.css')
      return `${a.kind === 'app' ? 'src/app' : 'src/core/components/ui'}/${[...(a.kind === 'components/ui' ? [] : dirs), `${base}${ext}`].join('/')}`;
    if (a.kind === 'app') return f;
    const role =
      c.role === 'hook'
        ? null
        : c.role === 'store'
          ? 'store'
          : a.kind.startsWith('services')
            ? 'service'
            : (c.role ?? 'utils');
    return `${prefix}/${[...(a.kind.startsWith('services') ? dirs.filter((d) => d !== 'server' && d !== 'db') : []), role ? `${base}.${role}${ext}` : `${base}${ext}`].join('/')}`;
  }
  if (a.feature === 'shell') return `src/app/_shell/${base}${ext}`;
  const root = `src/features/${a.feature}`;
  if (c.layer === 'shell') return f;
  const sub = f
    .replace(/^src\/(lib|components\/(ui|scene|plan|inspector|mobile|wall)|components|app)\//, '')
    .split('/')
    .slice(0, -1)
    .filter((d) => !['server', 'db'].includes(d))
    .map(kebab);
  const subPath = c.layer === 'presentation' ? sub : f.startsWith('src/lib/') ? sub : [];
  const name =
    ext === '.css'
      ? `${base}${ext}`
      : c.role && c.role !== 'hook'
        ? `${base}.${c.role}${ext}`
        : `${base}${ext}`;
  return `${root}/${c.layer}/${[...subPath, name].join('/')}`;
}

const rows = {};
const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
for (const f of files.sort()) {
  const a = assigned.get(f);
  const text = /\.(ts|tsx)$/.test(f) ? read(f) : '';
  const c =
    a.feature === 'core' && f.endsWith('.css') ? { layer: 'core', role: null } : classify(f, text);
  const users = new Set([...(importers.get(f) ?? [])].map((i) => featureOfFile(i) ?? 'other'));
  const usedBy = [...users].filter((u) => u !== a.feature).sort();
  const row = {
    feature: a.feature,
    layer:
      a.feature === 'shell'
        ? 'shell'
        : a.feature === 'core' && c.layer !== 'shell'
          ? 'core'
          : c.layer,
    newPath: newPathOf(f, a, c),
    confidence: a.confidence,
    reason: a.reason,
    lines: text ? text.split('\n').length : read(f).split('\n').length,
    usedBy,
  };
  if (usedBy.length >= 5) row.hotspot = true;
  rows[f] = previous[f]?.reviewed ? previous[f] : row;
}
// rows of files that already moved (old path gone) stay as the record of what migrated; newPath may have been renamed since
for (const [old, row] of Object.entries(previous)) {
  if (!rows[old] && !fileSet.has(old)) rows[old] = { ...row, migrated: true };
}
// uniqueness: two files must never share a new path
const seen = new Map();
for (const [f, r] of Object.entries(rows)) {
  if (seen.has(r.newPath)) {
    const ext = path.extname(r.newPath);
    r.newPath =
      r.newPath.slice(0, -ext.length) + '-' + kebab(path.dirname(f).split('/').pop()) + ext;
    r.confidence = 'low';
    r.reason += '; name collision resolved by the folder';
  }
  seen.set(r.newPath, f);
}

const byFeature = {};
for (const [f, r] of Object.entries(rows)) {
  const s = (byFeature[r.feature] ??= { files: 0, lines: 0, low: 0 });
  s.files++;
  s.lines += r.lines;
  if (r.confidence === 'low') s.low++;
}
if (process.argv.includes('--write')) {
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(rows, null, 1) + '\n');
}
const known = new Set([...Object.keys(FEATURES), 'core', 'shell']);
const unknown = Object.keys(byFeature).filter((x) => !known.has(x));
console.log(
  `feature-map: ${Object.keys(rows).length} files, ${Object.keys(byFeature).length} features${unknown.length ? ` (UNKNOWN: ${unknown})` : ''}`,
);
for (const [f, s] of Object.entries(byFeature).sort((a, b) => b[1].lines - a[1].lines))
  console.log(
    `  ${f.padEnd(14)} ${String(s.files).padStart(4)} files ${String(s.lines).padStart(7)} lines  low:${s.low}`,
  );
