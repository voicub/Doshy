// Local ESLint plugin: the rules that encode the architecture (docs/architecture.md). Severity is set per area in
// eslint.config.mjs: errors for src/features, src/core and test, warnings for the legacy folders until they migrate.
import { areaOf, featureOf, namingProblem, resolveSpecifier } from './naming.mjs';

const toRepoPath = (context) => {
  const file = context.filename.replaceAll('\\', '/');
  const cwd = context.cwd.replaceAll('\\', '/').replace(/\/$/, '');
  return file.startsWith(`${cwd}/`) ? file.slice(cwd.length + 1) : file;
};

/** The plan store is the shared kernel: every feature works on the plan, so every feature may import it (docs/architecture.md, hot spots). */
const SHARED_KERNEL = new Set([
  // catalog: the owner's own pieces (read and changed by plan files, sharing, the guest view, credits), a piece thumbnail and the 3D drawing of a piece's parts
  'src/features/catalog/application/custom.store',
  'src/features/catalog/presentation/pack-thumb',
  'src/features/catalog/presentation/item-parts',
  // plans: the plan store, the plan on screen (id, list, switching) and the small plan controls other surfaces embed
  'src/features/plans/application/plans.store',
  'src/features/plans/application/active-plan.store',
  'src/features/plans/presentation/level-switcher',
  'src/features/plans/presentation/level-view-toggle',
  'src/features/plans/presentation/plan-switcher',
  'src/features/plans/presentation/room-isolate',
  // devices: the icon of a device (the manual, Home Assistant or domain choice) is the same on cards, markers, room rows and the mobile cards
  'src/features/devices/presentation/device-glyph',
  // sky: the live sky (useSky) and the owner's sky choices are read by the scene, vegetation, weather, daylight and the HUD
  'src/features/sky/application/use-sky',
  'src/features/sky/application/sky-settings.store',
  // homes: which Home Assistant is on screen, its names, and the two plan-manager pieces (HomePick, HomesManager) the plans UI embeds
  'src/features/homes/application/homes.store',
  'src/features/homes/application/use-home-id',
  'src/features/homes/presentation/home-pick',
  'src/features/homes/presentation/homes-manager',
  // mdi-icons: the icon drawings every device marker needs, and the glyph that draws them
  'src/features/mdi-icons/application/mdi.store',
  'src/features/mdi-icons/application/use-mdi-icon',
  'src/features/mdi-icons/presentation/mdi-glyph',
  // site: what the surroundings state (the place and its data) and the two scene switches other features read
  'src/features/site/application/site.store',
  'src/features/site/application/site-align.store',
  'src/features/site/application/site-block.store',
]);

const REACT_LIKE = /^(react|react-dom|next|zustand)(\/|$)/;

/** What a file at `from` may not import, as a message or null. */
function boundaryProblem(from, spec, { relative }) {
  const here = featureOf(from);
  const { kind, target } = resolveSpecifier(from, spec);
  // the composition root wires every feature and core service on purpose
  if (from.startsWith('src/core/di/')) return null;
  if (from.startsWith('src/core/') && kind === 'repo' && target.startsWith('src/features/'))
    return 'core never imports a feature: move the shared piece into core or behind a domain interface';
  if (kind === 'repo' && /^src\/core\/di\/container\.server$|\.server\.module$/.test(target)) {
    const browser =
      /^src\/(core\/(components|hooks)|components)\//.test(from) ||
      ['application', 'presentation'].includes(here?.layer);
    if (browser) return 'browser code never imports the server container or a server module';
  }
  if (from.startsWith('src/lib/') && kind === 'repo' && /^src\/(components|app)\//.test(target))
    return 'src/lib never imports src/components or src/app';
  if (!here) return null;
  if (here.layer === 'domain' && kind === 'package' && REACT_LIKE.test(target))
    return `domain is framework free: no "${spec}"`;
  if (kind !== 'repo') return null;
  const there = featureOf(target);
  const isModule = from.endsWith('.module.ts');
  if (target.startsWith('src/core/components/') && here.layer !== 'presentation')
    return `${here.layer} never imports UI (src/core/components)`;
  if (!there) return null;
  if (there.feature !== here.feature) {
    return there.layer === 'domain' || SHARED_KERNEL.has(target)
      ? null
      : `a feature only imports another feature's domain (its public contract), not its ${there.layer}`;
  }
  // same feature
  if (here.layer === 'domain') {
    if (['data', 'application'].includes(there.layer) && isModule) return null; // the Inversify module binds the implementations of its own feature
    if (there.layer !== 'domain') return `domain never imports ${there.layer}`;
  }
  if (here.layer === 'data' && (there.layer === 'presentation' || there.layer === 'application'))
    return `data never imports ${there.layer}`;
  if (here.layer === 'application' && (there.layer === 'presentation' || there.layer === 'data'))
    return `application never imports ${there.layer}: resolve interfaces from domain with getInjection`;
  if (here.layer === 'presentation' && there.layer === 'data')
    return 'presentation never imports data: go through the store or hook of application';
  return null;
}

const imports = {
  meta: { type: 'problem', schema: [], messages: { m: '{{ text }}' } },
  create(context) {
    const from = toRepoPath(context);
    const area = areaOf(from);
    if (area === 'other') return {};
    const check = (node, spec, relative = true) => {
      if (typeof spec !== 'string') return;
      if (/\.(ts|tsx)$/.test(spec) && !spec.endsWith('.d.ts'))
        return context.report({
          node,
          messageId: 'm',
          data: { text: `import without the file extension: "${spec}"` },
        });
      if (spec.startsWith('../'))
        return context.report({
          node,
          messageId: 'm',
          data: { text: `no relative parent imports: use the "@/" alias instead of "${spec}"` },
        });
      const problem = boundaryProblem(from, spec, { relative });
      if (problem) context.report({ node, messageId: 'm', data: { text: problem } });
    };
    return {
      ImportDeclaration: (n) => check(n, n.source.value),
      ExportNamedDeclaration: (n) => n.source && check(n, n.source.value),
      ExportAllDeclaration: (n) => check(n, n.source.value),
      ImportExpression: (n) => n.source.type === 'Literal' && check(n, n.source.value),
      TSImportType: (n) => n.argument?.literal && check(n, n.argument.literal.value),
      CallExpression(n) {
        const arg = n.arguments[0];
        if (!arg || arg.type !== 'Literal') return;
        const c = n.callee;
        if (c.type === 'Identifier' && c.name === 'require') check(n, arg.value);
        if (
          c.type === 'MemberExpression' &&
          c.object.name === 'vi' &&
          ['mock', 'doMock', 'importActual'].includes(c.property.name)
        )
          check(n, arg.value);
      },
    };
  },
};

const legacyImports = {
  meta: { type: 'suggestion', schema: [], messages: { m: '{{ text }}' } },
  create(context) {
    const from = toRepoPath(context);
    if (!/^src\/(features|core)\//.test(from) || from.startsWith('src/core/di/')) return {};
    const check = (node, spec) => {
      if (typeof spec !== 'string') return;
      const { kind, target } = resolveSpecifier(from, spec);
      if (kind === 'repo' && /^src\/(lib|components|app)\//.test(target))
        context.report({
          node,
          messageId: 'm',
          data: {
            text: `depends on legacy code "${spec}": migrate it (docs/architecture/feature-map.json) or invert the dependency`,
          },
        });
    };
    return {
      ImportDeclaration: (n) => check(n, n.source.value),
      ExportNamedDeclaration: (n) => n.source && check(n, n.source.value),
      ExportAllDeclaration: (n) => check(n, n.source.value),
    };
  },
};

const filename = {
  meta: { type: 'problem', schema: [], messages: { m: '{{ text }}' } },
  create(context) {
    const from = toRepoPath(context);
    if (areaOf(from) === 'other') return {};
    return {
      Program(node) {
        const problem = namingProblem(from);
        if (problem)
          context.report({
            node,
            loc: { line: 1, column: 0 },
            messageId: 'm',
            data: { text: problem },
          });
      },
    };
  },
};

export default { rules: { imports, filename, 'legacy-imports': legacyImports } };
