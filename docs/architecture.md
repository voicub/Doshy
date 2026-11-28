# Architecture

Doshy follows the clean architecture of the `issue-tracker` project: feature folders with four layers, dependency injection with Inversify, Vitest tests that mirror `src/`, and lint rules that encode all of it. The code is moving there in waves; until a feature has moved, its files sit in `src/lib`, `src/components` and `src/app/api` (the legacy folders) and the rules are warnings there. This page is the contract: layout, names, boundaries, recipes and the progress table.

## Layout

```
src/features/<feature>/
  domain/        interfaces (I*Repository, I*UseCase, I*Gateway, I*Service), models and types, pure logic (*.utils.ts),
                 DI symbols (<feature>.types.ts), Inversify modules (<feature>.module.ts, <feature>.server.module.ts)
  data/          @injectable implementations: SQLite repositories and Home Assistant gateways (server), HTTP repositories (browser),
                 use cases (*.usecase.ts), datasources
  application/   zustand stores (*.store.ts) with init() and destroy(), hooks (use-*.ts)
  presentation/  React components (kebab-case.tsx, PascalCase export; *.screen.tsx, *.modal.tsx, *.form.tsx, *.sheet.tsx) + colocated .css
src/core/        cross-cutting code, never importing a feature
  di/            container.ts (browser safe) and container.server.ts (the composition roots)
  services/      db (connection, migrations, backup), http (api, refuse, replies), home-assistant, logger
  lib/ utils/    theme, quality, viewport, display, frame pacing; guards, math, caches, small helpers
  hooks/         use-*.ts hooks shared by several features
  components/ui/ UI primitives (HudPanel, Segmented, TipLayer, ...)
src/app/         Next.js App Router shells only: page.tsx, layout.tsx, route.ts that resolve a use case and shape the HTTP reply,
                 src/app/_shell/ the composition components where features meet (Dashboard, Scene3D, ...), src/proxy.ts, src/instrumentation.ts
test/            mirrors src/: src/features/x/data/y.ts is tested by test/features/x/data/y.test.ts
                 *.fake.ts (in-memory implementations of interfaces), *.fixture.ts (builders), *.harness.ts (drivers), test/support/, test/setup.ts
src/lib, src/components   LEGACY: the code that has not moved yet (see "Status")
```

Aliases: `@/` is `src/`, `@test/` is `test/`. There is no other way to import across folders.

## Names (enforced by `npm run lint` and `scripts/arch/check-style.mjs`)

| What | Name |
|---|---|
| logic files | kebab-case with a dotted role: `mobile-dashboards.repository.interface.ts`, `.repository.ts`, `.sqlite.repository.ts`, `.http.repository.ts`, `.usecase.ts`, `.usecase.interface.ts`, `.service.ts`, `.gateway.ts`, `.datasource.ts`, `.model.ts`, `.types.ts`, `.module.ts`, `.store.ts`, `.utils.ts`, `.constants.ts`, `.errors.ts`, `.registry.ts`, `.adapter.ts`, `.runtime.ts`, `.selectors.ts`, `.guard.ts`, `.wire.ts` |
| components | kebab-case filename, PascalCase export: `mobile-card-list.tsx` exports `MobileCardList`; `*.screen.tsx`, `*.modal.tsx`, `*.form.tsx`, `*.sheet.tsx`, `*.context.tsx` |
| hooks | `use-<name>.ts` |
| css | same basename as its component: `mobile-card-list.css` |
| tests | `<source name>.test.ts`; `.fake.ts`, `.fixture.ts`, `.harness.ts` beside them |
| Next.js mandated | `page.tsx`, `layout.tsx`, `route.ts`, `error.tsx`, ... keep their names |

The roles live in `scripts/arch/naming.mjs`; add one there (with a reason in the commit) when none fits. Also: no `any`, no `ReturnType<typeof fn>` (name the type), top-level `import type`, files of about 300 lines or less (a warning while migrating: do not force-split mechanically), no em or en dashes and no emojis anywhere (code, comments, strings, docs), imports through `@/` without a file extension, `./sibling` only inside the same folder, never `../`.

## Import boundaries

| From | May import | Never |
|---|---|---|
| `domain` | its own domain, other features' domain, `src/core` | `data`, `application`, `presentation` (except `*.module.ts`, which binds its own `data` and `application`), `react`, `next`, `zustand`, `src/core/components` |
| `data` | domain, core | `application`, `presentation`, `src/core/components` |
| `application` | domain, core | `data` (resolve interfaces with `getInjection`), `presentation`, the server container |
| `presentation` | domain, application, core (also `src/core/components`) | `data`, the server container |
| a feature, from another feature | the other feature's `domain` only (its public contract) | its `data`, `application`, `presentation` |
| `src/core` | `src/core` | any feature, except `src/core/di/**` (the composition roots) |
| `src/app` (routes, pages, `_shell`) | anything | |

While code is legacy, `src/features` and `src/core` may still import `@/lib/*`, `@/components/*`: that is a warning (`arch/legacy-imports`), listed by `npm run lint:all`. Driving those warnings to zero is how a migration ends. Everything else in the table is an error (`arch/imports`).

Features meet in three places only: another feature's **domain contract** (an interface and its DI symbol), a **composition component** in `src/app/_shell` (or a page), and **core**. Never reach into another feature's store: put the interface in the owner's domain and resolve it with `getInjection`.

## Dependency injection

Anything with side effects or I/O (database, fetch, Home Assistant, files, timers, the clock when it matters) sits behind an interface in `domain/` and an `@injectable` class in `data/` (or `application/` for store backed services), bound in the feature's module. Pure computation stays a pure function in `domain/*.utils.ts`: no class, no DI.

There is one container, singleton scope (`src/core/di/container.ts`). Two files compose it because the browser must never bundle `node:sqlite`:

- `container.ts`: browser safe. Loads the modules that bind HTTP repositories and the services stores need. Stores import `getInjection` from here.
- `container.server.ts`: loads the server modules (`<feature>.server.module.ts`: SQLite repositories, gateways, use cases) into the same container and re-exports `getInjection`. Only `route.ts`, server pages and `instrumentation.ts` import it (the `arch/imports` rule refuses it elsewhere).

Recipe for a feature, using the mobile dashboards as the example:

1. Interfaces and models in `domain/`: `mobile-dashboards.repository.interface.ts` (the server persistence port, takes a `DbScope`), `mobile-dashboards.usecase.interface.ts`, `mobile-dashboards.http.repository.interface.ts` is the browser port. A type that crosses the wire is a model with its hand written sanitiser (`mobile-dashboard.model.ts`); there is no Zod in this project.
2. Symbols in `domain/mobile.types.ts`:
   ```ts
   export const MOBILE_TYPES = {
     DashboardsRepository: Symbol.for('MobileDashboardsRepository'), // server
     DashboardsUseCase: Symbol.for('MobileDashboardsUseCase'), // server
     DashboardsClient: Symbol.for('MobileDashboardsClient'), // browser
   };
   ```
3. Implementations in `data/`: `@injectable()` classes that take their collaborators with `@inject(SYMBOL)`; the SQLite repository gets the connection from `IDatabaseService.open(scope)`.
4. Modules in `domain/`: `mobile.module.ts` (browser: the HTTP repository) and `mobile.server.module.ts` (server: the SQLite repository, the use case, a daily purge task for `DB_TYPES.DailyTask`).
5. Register: one `ApplicationContainer.load(...)` line in `container.ts` and in `container.server.ts`.
6. Store in `application/`: resolves its repository when created, exposes `init()` and `destroy()` actions.
7. Route in `src/app/api/...`: thin.

### A server route

```ts
import { getInjection } from '@/core/di/container.server';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const dashboards = getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase);
  return http.handle(req, {}, (scope) => http.reply({ dashboards: dashboards.list(scope) }));
}
```

`http.handle` does the same-origin check, the rate limit (`{ write: true }` for changes), turns an `HttpError` into its plain reply and anything else into a 500 that leaks nothing. The URL and the reply shape of a route never change when its feature moves. `http.api(req, opts, (db) => ...)` is the older shape for routes that still work on the connection; it goes away with the last such route.

### A browser repository

The browser never sees SQLite. Its repository is an HTTP client behind an interface, with the caching and sanitising the old `*Client.ts` did:

```ts
@injectable()
export class MobileDashboardsHttpRepository implements IMobileDashboardsClient {
  async list(): Promise<MobileSummary[]> { /* fetch /api/db/mobile, clean the rows */ }
}
```

A store resolves it with `getInjection<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient)`.

### A store

```ts
const createStore = (client: IMobileDashboardsClient) =>
  create<State>((set, get) => ({
    dashboards: [],
    actions: {
      init: async () => { /* load */ },
      destroy: () => { /* clear timers, subscriptions */ },
    },
  }));
export const useMobileDashboardsStore = createStore(getInjection<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient));
```

## Testing

Vitest (`npm run test:unit`), tests in `test/` mirroring `src/`. Coverage is reported (`npm run test:coverage`), not enforced yet: each migrated feature keeps or grows its tests and the gate is ratcheted later.

- **Fakes** (`*.fake.ts`) implement a domain interface in memory and extend `FakeBase<keyof IThing>` (`test/support/fake-base.ts`), which gives `failNext(method, error?)`, `holdNext(method)` (returns `release`, to observe loading states) and `callsTo(method)`. They behave like the real thing: ids are generated, lists keep the real order, state is replaced, never mutated.
- **Fixtures** (`*.fixture.ts`) build domain data: `makeMobileDashboard(overrides)`.
- **Stores** resolve their dependencies with `getInjection`, so a test replaces the container once and binds the fakes before it imports the store:
  ```ts
  vi.mock('@/core/di/container', async () => (await import('@test/core/di/container.fake')).containerModule);

  async function load() {
    vi.resetModules(); // a fresh store per test
    const client = bindFake<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient, new FakeMobileDashboardsClient());
    return { client, ...(await import('@/features/mobile/application/mobile-dashboards.store')) };
  }

  it('shows the error and stops loading when the list cannot be read', async () => {
    const { client, useMobileDashboardsStore } = await load();
    client.failNext('list', new Error('offline'));
    await useMobileDashboardsStore.getState().actions.init();
    expect(useMobileDashboardsStore.getState()).toMatchObject({ loading: false, error: 'offline' });
  });
  ```
- **SQLite repositories** run on a real in-memory (or temp file) database: `tempDb()` from `test/core/services/db/test-db.harness.ts` gives a migrated throwaway database, and a small `DatabaseService` double hands it out for any scope.
- **HTTP repositories** run against a stubbed `fetch` (`vi.stubGlobal('fetch', ...)`) that returns the wire shapes.
- **Use cases** run on fake repositories.
- Assert behaviour: inputs to outputs, boundaries, errors, state transitions, escaping. Not wiring, not mock echoes, not wording. No wall clock sleeps (inject a clock), no real network or Home Assistant, files only in a temp folder.

## Migrating one feature, step by step

1. Read its rows in `docs/architecture/feature-map.json` (`npm run arch:map` regenerates the draft; rows you mark `"reviewed": true` are kept). Fix `feature`, `layer` and `newPath` where the draft is wrong.
2. `node scripts/arch/move.mjs --feature <name> --dry`, then without `--dry` and with `--check --status`. It `git mv`s the files (and their colocated css, mirrored tests, fakes, fixtures), rewrites every import, `vi.mock`, `new URL(...)` and docs mention, and updates the status table. One move at a time: it takes an exclusive lock.
3. Split what the old file mixed: pure logic to `domain/*.utils.ts`, SQL to a repository, orchestration to a use case, `fetch` to an HTTP repository, state to a store.
4. Write the interfaces, symbols, modules; register them in the containers.
5. Make routes thin (`http.handle` plus a use case).
6. Tests: move the old ones to their mirror path (the codemod did), add fakes and fixtures, test stores on fakes, repositories on a fake DB or `fetch`.
7. `npm run format -- <your folders>` (never a folder you did not move), `npm run check`, then a browser look at the feature.
8. Update the feature's `docs/<feature>.md` and the status table (`npm run arch:status -- --write`).


## Feature inventory

The plan for the remaining migration: the final feature list, DI modules, dependencies, waves and the shared files (hot spots) with their owners. Generated from `docs/architecture/feature-map.json` and `scripts/arch/features.mjs` by `node scripts/arch/inventory.mjs --write`.

<!-- INVENTORY:BEGIN -->
<!-- INVENTORY:END -->

## Status

<!-- STATUS:BEGIN -->
<!-- STATUS:END -->

## Commands

| Action | Command |
|---|---|
| Dev server | `npm run dev` |
| Typecheck (TypeScript 7, native) | `npm run typecheck` |
| Lint, errors only | `npm run lint` (`lint:all` also shows the warnings, `lint:fix` fixes) |
| Format | `npm run format -- <paths>` and `npm run format:check` (Prettier covers `src/features`, `src/core`, `test`, `scripts/arch`; legacy folders are in `.prettierignore` until they move) |
| Unit tests | `npm run test:unit` (`test:watch`, `test:coverage`) |
| Everything dependency free (style rules, arch scripts, python helper, Vitest) | `npm test` |
| Typecheck + lint + tests | `npm run check` |
| Migration status | `npm run arch:status` |
| Move files and fix references | `node scripts/arch/move.mjs <map.json> \| --feature <name> [--dry] [--check] [--status]` |
| Draft feature map | `node scripts/arch/feature-map.mjs --write` |

Tooling notes: `typescript` in `package.json` is the JavaScript API build (`@typescript/typescript6`) because typescript-eslint and the codemod need the compiler API; the native TypeScript 7 is installed as `typescript7` and runs `npm run typecheck` in a couple of seconds. The unit tests need no browser. There is no end to end suite yet.
