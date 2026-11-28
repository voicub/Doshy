// Single source of truth for the architecture rules that are about paths: area, feature, layer and file naming.
// Used by the ESLint plugin (scripts/arch/eslint-plugin.mjs), the status report and the feature map generator.
// Everything here works on repo-relative POSIX paths ("src/features/mobile/domain/x.model.ts").

export const LAYERS = ['domain', 'data', 'application', 'presentation'];

/** Roles a logic file may carry as its last dotted segment: `mobile-dashboards.repository.ts`. */
export const LOGIC_ROLES = new Set([
  'repository',
  'usecase',
  'service',
  'gateway',
  'datasource', // implementations and their interfaces (`x.repository.interface.ts`)
  'model',
  'types',
  'module',
  'store',
  'utils',
  'constants',
  'errors',
  'registry',
  'adapter',
  'runtime',
  'selectors',
  'guard',
  'wire',
]);
/** `x.<role>.interface.ts`: the contract of an implementation. */
export const INTERFACE_OF = new Set([
  'repository',
  'usecase',
  'service',
  'gateway',
  'datasource',
  'adapter',
  'guard', // a request guard port (polyhaven-request.guard.interface.ts)
]);
/** Dotted suffixes of a React file: `issue-card.tsx`, `mobile-viewer.screen.tsx`. */
export const COMPONENT_ROLES = new Set(['screen', 'modal', 'form', 'sheet', 'context']);
/** Roles that only exist under `test/`. */
export const TEST_ROLES = new Set(['test', 'fake', 'fixture', 'harness', 'setup', 'shim']);

/** Files whose name Next.js (or the toolchain) dictates. */
export const MANDATED = new Set([
  'page',
  'layout',
  'loading',
  'error',
  'global-error',
  'not-found',
  'template',
  'default',
  'route',
  'manifest',
  'sitemap',
  'robots',
  'opengraph-image',
  'icon',
  'apple-icon',
  'proxy',
  'instrumentation',
  'globals.d',
]);
/** Files under `test/` named by their purpose, not by a source file. */
export const TEST_FREE_NAMES = new Set(['setup', 'coverage-exclusions']);

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const LEGACY_ROOTS = [
  'src/lib/',
  'src/components/',
  'src/app/',
  'test/lib/',
  'test/components/',
  'test/app/',
];

/** `strict` (errors), `legacy` (warnings while it migrates) or `other` (not governed). */
export function areaOf(path) {
  if (path.startsWith('src/features/') || path.startsWith('src/core/')) return 'strict';
  if (path.startsWith('test/'))
    return LEGACY_ROOTS.some((r) => path.startsWith(r)) ? 'legacy' : 'strict';
  if (path === 'src/proxy.ts' || path === 'src/instrumentation.ts') return 'strict';
  if (LEGACY_ROOTS.some((r) => path.startsWith(r))) return 'legacy';
  return 'other';
}

/** `{ feature, layer }` of a path under `src/features/<feature>/<layer>/`, else null. */
export function featureOf(path) {
  const m = /^src\/features\/([^/]+)\/(domain|data|application|presentation)\//.exec(path);
  return m ? { feature: m[1], layer: m[2] } : null;
}

/** Message for a path that breaks the naming rules, or null. Directories and the file name are both checked. */
export function namingProblem(path) {
  if (!/\.(ts|tsx)$/.test(path)) return null;
  if (path.endsWith('.d.ts')) return null;
  if (path === 'src/core/di/container.ts' || path === 'src/core/di/container.server.ts')
    return null; // the composition roots
  const parts = path.split('/');
  const file = parts[parts.length - 1];
  const dirs = parts.slice(0, -1);
  const inApp = path.startsWith('src/app/');
  for (const d of dirs) {
    if (inApp && (/^\[.+\]$/.test(d) || /^\(.+\)$/.test(d) || d === '_components')) continue;
    if (!/^[a-z0-9._-]+$/.test(d)) return `folder "${d}" must be lower-case kebab-case`;
  }
  const isTsx = file.endsWith('.tsx');
  const base = file.replace(/\.tsx?$/, '');
  if (inApp && MANDATED.has(base)) return null;
  if (!inApp && (path === 'src/proxy.ts' || path === 'src/instrumentation.ts')) return null;
  const segs = base.split('.');
  for (const s of segs)
    if (!KEBAB.test(s))
      return `"${file}": every dotted part must be kebab-case (lower-case, digits, dashes)`;
  const inTest = path.startsWith('test/');
  const role = segs[segs.length - 1];
  if (inTest) {
    if (path.startsWith('test/support/') || (dirs.length === 1 && TEST_FREE_NAMES.has(base)))
      return null;
    if (segs.length < 2 || !TEST_ROLES.has(role))
      return `"${file}": a test file ends in .test.ts, .fake.ts, .fixture.ts, .harness.ts, .setup.ts or .shim.ts`;
    return null;
  }
  if (segs.length === 1) {
    if (base.startsWith('use-')) return null; // hook
    if (isTsx) return null; // component: kebab-case filename
    return `"${file}": a logic file needs a role suffix (${[...LOGIC_ROLES].slice(0, 6).join(', ')}, ...): "${base}.utils.ts"`;
  }
  if (isTsx)
    return COMPONENT_ROLES.has(role)
      ? null
      : `"${file}": a component is "name.tsx" or "name.<${[...COMPONENT_ROLES].join('|')}>.tsx"`;
  if (role === 'interface')
    return INTERFACE_OF.has(segs[segs.length - 2])
      ? null
      : `"${file}": ".interface" must follow ${[...INTERFACE_OF].join(', ')}`;
  if (!LOGIC_ROLES.has(role))
    return `"${file}": unknown role ".${role}"; roles: ${[...LOGIC_ROLES].join(', ')} (add a new one in scripts/arch/naming.mjs)`;
  return null;
}

/** `{ kind, target }` of an import specifier seen from `fromPath`: a repo path for aliases and relatives, or a package name. */
export function resolveSpecifier(fromPath, spec) {
  if (spec.startsWith('@/')) return { kind: 'repo', target: `src/${spec.slice(2)}` };
  if (spec.startsWith('@test/')) return { kind: 'repo', target: `test/${spec.slice(6)}` };
  if (spec.startsWith('.')) {
    const out = fromPath.split('/').slice(0, -1);
    for (const seg of spec.split('/')) {
      if (seg === '.' || seg === '') continue;
      if (seg === '..') out.pop();
      else out.push(seg);
    }
    return { kind: 'repo', target: out.join('/') };
  }
  return { kind: 'package', target: spec };
}
