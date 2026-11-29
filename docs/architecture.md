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
  services/      db (connection, migrations, backup), http (handle, refuse, reply, bounded bodies), home-assistant, logger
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

## The shell (`src/app/_shell`)

The shell is the one place that imports every feature's presentation and application entries; no feature ever imports it. It holds the composition components (`dashboard.tsx` with `dashboard-panels.tsx`, `use-left-panel.ts`, `use-device-cards.ts`, `use-dashboard-effects.ts`, `lazy-panels.tsx`, `inspector.tsx`; `scene-3d.tsx` and `item-mesh.tsx`; `dock*.tsx`, `compact-strip.tsx`, `compact-menu.tsx`, `brand.tsx`, `compass-hud.tsx`; `app-root.tsx`, `embed-dashboard.tsx`, `mobile-viewer.tsx` with `mobile-panels.tsx`, `guest-page.tsx` with `guest-scene.tsx`) and the root effects the layout mounts (`theme-class.tsx`, `viewport-class.tsx`, `crash-screen.tsx`, `open-room.tsx`). Each feature exposes one presentation entry (a Panel, Host or scene part) that the shell places in a slot of `src/core/components/ui/hud-slots.css`; the z-index ladder (`src/app/layers.css`) is untouched.

When a feature needs a piece of another feature, the shell hands it in instead of the feature reaching for it:

| Feature part | Slot | Filled by |
|---|---|---|
| `scene3d` `Levels` | `ItemMesh` prop (draws one piece of the plan) | `scene-3d.tsx` passes `item-mesh.tsx` |
| `mobile` `MobileApp` | `panels` prop (device cards, climate panel, state polling) and `overlay` | `mobile-viewer.tsx` passes `mobile-panels.tsx` |
| `guests` `GuestEntry` | `scene` prop (the shared home) | `guest-page.tsx` passes `guest-scene.tsx` |
| the Poly Haven panels other features open | `polyhaven/presentation/polyhaven-lazy` (shared kernel, lazy components) | used directly |

`src/app/layout.tsx`, `page.tsx`, `error.tsx`, `global-error.tsx` and `manifest.ts` stay thin Next entries that mount shell components.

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

`http.handle` does the same-origin check, the rate limit (`{ write: true }` for changes, `{ heavy: true }` for a backup import, `{ connect: true }` for a typed Home Assistant address), turns an `HttpError` into its plain reply `{ error, code }` and anything else into a 500 that leaks nothing. The URL and the reply shape of a route never change when its feature moves.

A route is a shell and nothing else:

- it resolves its use case (and `IHttpService`) with `getInjection` from the server container, and shapes the HTTP reply (`http.reply`, `http.replyRaw`, a `Response` for bytes or a stream);
- bodies are read through the service (`http.readJson(req, max)`, `http.readBytes(req, types, max)`, `http.requireType`), so the 415, 413 and 400 refusals are the same everywhere; the cap is a domain constant;
- routes that cannot use a database scope (Home Assistant, site, icons, guests) start with `http.refuse(req)` (same-origin, optionally the write rate limit) or a use case `gate(req)`;
- no `node:` import, no SQL, no `fetch`, no `process.env`, no parsing or branching on business rules: that is the use case. `src/app/**/page.tsx`, `layout.tsx` and `error.tsx` render a composition component from `_shell`.

Tests: `test/app/api/**/route.test.ts` call the exported handlers directly with `routeRequest()` and `useRouteDatabase()` from `test/app/api/route-harness.ts` (a throwaway migrated database, the real container). Cover per route family: the success status and `cache-control: no-store`, the cross-site refusal (403, `CROSS_SITE`), the 415 and 413 body refusals, the 429 of the rate limit (use-case or `rateLimit` tests, the window is per process), and the `X-Housey-Test` scope (`TEST_SCOPE`, a bad token is 400). Do not stub the use case in a route test: the route and the use case together are what the URL promises.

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

### Ports that core defines and features bind

`src/core` never imports a feature, so when core needs something only a feature knows, it defines the port and the feature binds an adapter in its server module (core takes the adapters with `@multiInject(...) @optional()`, the way `DatabaseService` takes `DB_TYPES.DailyTask`):

| Port (core) | Symbol | Bound by | Adapter |
|---|---|---|---|
| `ISettingKeyGuard` (refuses a setting key before it is written) | `DB_TYPES.SettingKeyGuard` | plans | `PlanSettingsKeyGuard` (`housey-plan.<id>` only for a plan that exists) |
| `IDbInfoContributor` (numbers of the Data panel and the newest change) | `DB_TYPES.InfoContributor` | plans, models | `PlansDbInfoAdapter` (plan, versions, dashboards), `ResourcesDbInfoAdapter` (files) |

The same rule decides where a shared file lives: no feature import and no I/O dependency on one means `src/core` (`Sheet`, `Sparkline`, `DataBits`, `DisplayHint`, `GraphicsNotice`, `useReportInset`, the panel inset store); it reads one feature's data, so that feature owns it (`useSeries` in live, `useItemIcon` in mdi-icons, the area store in devices, the lighting store in polyhaven); it composes several features, so it is a shell component in `src/app/_shell` (the Data, Display and Graphics panels, `useHotkeys`).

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
| feature | state | migrated | remaining | lines | what |
|---|---|---|---|---|---|
| advisor | migrated | 44 | 0 | 1857 | The energy advisor: prices, forecast, reminders. |
| alerts | migrated | 31 | 0 | 1286 | Alarm focus, banners and beeps. |
| ambient | migrated | 21 | 0 | 2662 | Ambient life: vacuum map and drive, pets, critters, smoke. |
| anomaly | migrated | 28 | 0 | 1418 | Home health: unusual behaviour found in history. |
| appliances | migrated | 53 | 0 | 2890 | Appliance cards: curtains, laundry (washdata), pressure. |
| arrival | migrated | 11 | 0 | 1040 | The arrival scene: lights and sounds when you come home. |
| assist | migrated | 18 | 0 | 493 | Assist voice and text conversation. |
| automations | migrated | 23 | 0 | 1012 | Creating Home Assistant automations from the plan. |
| calendar | migrated | 25 | 0 | 1464 | The calendar panel and its events. |
| cars | migrated | 66 | 0 | 8130 | Procedural cars: designs, builder, models, paint, energy ring. |
| catalog | migrated | 90 | 0 | 15334 | Furniture, decor and kit catalog, catalog search and drawer, custom catalog items. |
| commands | migrated | 18 | 0 | 1042 | The command box and the command palette. |
| core | migrated | 153 | 0 | 6880 | Cross-cutting services, libs and UI primitives (src/core). |
| daylight | migrated | 16 | 0 | 1511 | Daylight study: sun path, rays, preview. |
| devices | migrated | 96 | 0 | 5791 | Home Assistant devices as plan items: device cards, entity browser and pickers, the everything panel. |
| energy | migrated | 29 | 0 | 1969 | Energy flow, energy insights and sources. |
| floor-photo | migrated | 23 | 0 | 1266 | Making a floor from a photo. |
| garden | migrated | 45 | 0 | 4911 | Garden elements: fences, gates, lights, play kits, studio garden, railings, lines. |
| guests | migrated | 44 | 0 | 1597 | Guest links, guest view and the guest API. |
| homes | migrated | 21 | 0 | 623 | Several Home Assistant homes: connections, home switcher, home names. |
| live | migrated | 37 | 0 | 3036 | The Live view: layers, live bar, live data, heat map, statistics. |
| maintenance | migrated | 23 | 0 | 993 | Maintenance board and reminders. |
| map | migrated | 35 | 0 | 1989 | Zones and persons map. |
| mdi-icons | migrated | 22 | 0 | 794 | The Material Design icon library. |
| measure | migrated | 26 | 0 | 1249 | Measuring on the plan. |
| mobile | migrated | 139 | 0 | 10334 | Mobile dashboards: model, cards, templates, viewer and configurator. |
| models | migrated | 39 | 0 | 1466 | Imported 3D models: search, import, library, rank. |
| offline | migrated | 12 | 0 | 331 | Offline worker, offline chip and cache. |
| plan-editor | migrated | 176 | 0 | 11375 | The 2D editor and the 3D edit overlay: tools, gestures, selection, inspector panels, annotations. |
| plans | migrated | 97 | 0 | 8322 | Plan document model, geometry, levels, rooms, walls, openings, starter plan, saved plans and their versions. |
| polyhaven | migrated | 38 | 0 | 3269 | Poly Haven: HDRI, materials and models. |
| presence | migrated | 14 | 0 | 945 | People as avatars on the plan. |
| replay | migrated | 20 | 0 | 912 | History replay and the timeline. |
| routines | migrated | 32 | 0 | 1702 | The routine finder: habits found in history and their recipes. |
| scene3d | migrated | 84 | 0 | 5711 | The react-three-fiber scene: meshes, camera, lighting, post effects, roofs, walls, shells. |
| scenes | migrated | 25 | 0 | 1184 | Scenes and the scene editor. |
| sharing | migrated | 12 | 0 | 806 | Sharing plans and packs: export, import, preview. |
| shell | migrated | 53 | 0 | 5185 | Composition components where features meet (src/app/_shell). |
| site | migrated | 124 | 0 | 7919 | The surroundings: buildings, terrain, tiles, city, photo, OSM and Overture data. |
| sky | migrated | 49 | 0 | 3622 | Real sky: sun, moon, stars, planets, ISS, sky gradient and chart. |
| snapshots | migrated | 12 | 0 | 903 | Snapshots, images and turntable video. |
| trace | migrated | 39 | 0 | 1651 | Tracing a floor plan from an image. |
| utilities | migrated | 17 | 0 | 1246 | Utility lines (water, power, gas) and shut-off safety. |
| vegetation | migrated | 46 | 0 | 6594 | Plants, trees, lawns, foliage atlases and the seasons. |
| walkthrough | migrated | 18 | 0 | 1724 | Walking through the home in first person. |
| wall-display | migrated | 11 | 0 | 510 | Wall display, kiosk and embed shells. |
| weather | migrated | 19 | 0 | 1298 | Forecast, wind, rain and the weather presentation. |

Total: 2074 migrated, 0 remaining.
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
