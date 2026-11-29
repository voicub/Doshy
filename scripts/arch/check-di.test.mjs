// Tests of the DI composition check (check-di.mjs) on in-memory sources.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diProblems } from './check-di.mjs';

const MODULE_A = `import { ContainerModule } from 'inversify';
import { RepoA } from '@/features/a/data/repo';
export const AModule = new ContainerModule((o) => { o.bind<I>(A_TYPES.Repo).to(RepoA); });`;
const MODULE_B = `import { ContainerModule } from 'inversify';
import { RepoB } from '@/features/b/data/repo';
export const BModule = new ContainerModule((o) => { o.bind<I>(B_TYPES.Repo).to(RepoB); });`;
const base = {
  'src/features/a/domain/a.module.ts': MODULE_A,
  'src/features/a/data/repo.ts': 'class RepoA {}',
  'src/features/b/domain/b.module.ts': MODULE_B,
  'src/features/b/data/repo.ts': 'class RepoB { constructor(@inject(A_TYPES.Repo) a: I) {} }',
};

test('a store that resolves a symbol imports the module that binds it', () => {
  const store = (imports) =>
    `import { getInjection } from '@/core/di/container';\n${imports}\nconst r = getInjection(A_TYPES.Repo);`;
  assert.deepEqual(diProblems({ ...base, 'src/features/a/application/x.store.ts': store('') }), [
    [
      'src/features/b/domain/b.module.ts',
      'repo injects A_TYPES.Repo: import src/features/a/domain/a.module here',
    ],
    [
      'src/features/a/application/x.store.ts',
      'uses A_TYPES.Repo: import src/features/a/domain/a.module',
    ],
  ]);
  const fixed = {
    ...base,
    'src/features/b/domain/b.module.ts': `import '@/features/a/domain/a.module';\n${MODULE_B}`,
  };
  assert.deepEqual(
    diProblems({
      ...fixed,
      'src/features/a/application/x.store.ts': store("import '@/features/a/domain/a.module';"),
    }),
    [],
  );
});

test('a route needs the server module, not the browser one', () => {
  const sources = {
    'src/features/a/domain/a.server.module.ts': MODULE_A,
    'src/features/a/data/repo.ts': 'class RepoA {}',
    'src/app/api/a/route.ts': `import { getInjection } from '@/core/di/container.server';\ngetInjection(A_TYPES.Repo);`,
  };
  assert.match(diProblems(sources)[0][1], /import src\/features\/a\/domain\/a\.server\.module/);
  sources['src/app/api/a/route.ts'] =
    `import { getInjection } from '@/core/di/container.server';\nimport '@/features/a/domain/a.server.module';\ngetInjection(A_TYPES.Repo);`;
  assert.deepEqual(diProblems(sources), []);
});

test('the core modules and the database ports are loaded with the container and need no import', () => {
  const sources = {
    'src/core/services/http/http.module.ts': `export const HttpModule = new ContainerModule((o) => { o.bind<I>(HTTP_TYPES.HttpService).to(S); });`,
    'src/app/api/a/route.ts': `import { getInjection } from '@/core/di/container.server';\ngetInjection(HTTP_TYPES.HttpService);`,
  };
  assert.deepEqual(diProblems(sources), []);
});
