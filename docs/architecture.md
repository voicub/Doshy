# Architecture

Doshy follows the clean architecture of the `issue-tracker` project: feature folders with four layers, dependency injection with Inversify, Vitest tests that mirror `src/`, and lint rules that encode all of it. Every file lives in `src/features/<feature>`, `src/core` or `src/app`. This page is the contract: layout, names, boundaries, recipes, coverage and the known backlog.

## Layout

```
src/features/<feature>/
  domain/        interfaces (I*Repository, I*UseCase, I*Gateway, I*Service), models and types, pure logic (*.utils.ts),
                 DI symbols (<feature>.types.ts), Inversify modules (<feature>.module.ts, <feature>.server.module.ts)
  data/          @injectable implementations: SQLite repositories and Home Assistant gateways (server), HTTP repositories (browser),
                 use cases (*.usecase.ts), datasources
  application/   zustand stores (*.store.ts) with init() and destroy(), hooks (use-*.ts), command rows (*-commands.utils.ts)
  presentation/  React components (kebab-case.tsx, PascalCase export; *.screen.tsx, *.modal.tsx, *.form.tsx, *.sheet.tsx) + colocated .css
src/core/        cross-cutting code, never importing a feature
  di/            container.ts (browser safe), container.server.ts (server) and the runtimes (document-sync.runtime.ts)
  services/      db (connection, migrations, settings, backup), http (handle, refuse, reply, bounded bodies), home-assistant, supervisor (the add-on's ingress address, for /api/index), logger
  lib/ utils/    theme, quality, viewport, display, frame pacing; guards, math, caches, small helpers
  hooks/         use-*.ts hooks shared by several features
  components/ui/ UI primitives (HudPanel, Segmented, TipLayer, Sheet, ...)
src/app/         Next.js App Router shells only: page.tsx, layout.tsx, route.ts that resolve a use case and shape the HTTP reply,
                 src/app/_shell/ the composition components where features meet, the global css (theme tokens, layers),
                 src/proxy.ts and src/instrumentation.ts
test/            mirrors src/: a source file is tested by the same path under test/ with .test.ts
                 *.fake.ts (in-memory implementations of interfaces), *.fixture.ts (builders), *.harness.ts (drivers), test/support/, test/setup.ts
```

Aliases: `@/` is `src/`, `@test/` is `test/`. There is no other way to import across folders.

## Names (enforced by `npm run lint` and `scripts/arch/check-style.mjs`)

| What | Name |
|---|---|
| logic files | kebab-case with a dotted role: `mobile-dashboards.repository.interface.ts`, `.repository.ts`, `.sqlite.repository.ts`, `.http.repository.ts`, `.usecase.ts`, `.usecase.interface.ts`, `.service.ts`, `.gateway.ts`, `.datasource.ts`, `.model.ts`, `.types.ts`, `.module.ts`, `.store.ts`, `.utils.ts`, `.constants.ts`, `.errors.ts`, `.registry.ts`, `.registry.interface.ts`, `.source.ts` (one library of the model finder, `data/sources/<id>.source.ts`), `.source.interface.ts`, `.adapter.ts`, `.runtime.ts`, `.selectors.ts`, `.guard.ts`, `.wire.ts` |
| components | kebab-case filename, PascalCase export: `mobile-card-list.tsx` exports `MobileCardList`; `*.screen.tsx`, `*.modal.tsx`, `*.form.tsx`, `*.sheet.tsx`, `*.context.tsx` |
| hooks | `use-<name>.ts` |
| css | same basename as its component: `mobile-card-list.css` |
| tests | `<source name>.test.ts`; `.fake.ts`, `.fixture.ts`, `.harness.ts` beside them |
| Next.js mandated | `page.tsx`, `layout.tsx`, `route.ts`, `error.tsx`, ... keep their names |

The roles live in `scripts/arch/naming.mjs`; add one there (with a reason in the commit) when none fits. Also: no `any`, no `ReturnType<typeof fn>` (name the type), top-level `import type`, files of about 300 lines or less (a warning, see the backlog), no em or en dashes and no emojis anywhere (code, comments, strings, docs), imports through `@/` without a file extension, `./sibling` only inside the same folder, never `../`. Every path a doc or a code comment names must exist: `scripts/arch/check-docs.mjs` fails otherwise.

## Import boundaries

| From | May import | Never |
|---|---|---|
| `domain` | its own domain, other features' domain, `src/core` | `data`, `application`, `presentation` (except `*.module.ts`, which binds its own `data` and `application`), `react`, `next`, `zustand`, `src/core/components` |
| `data` | domain, core | `application`, `presentation`, `src/core/components` |
| `application` | domain, core | `data` (resolve interfaces with `getInjection`), `presentation`, the server container |
| `presentation` | domain, application, core (also `src/core/components`) | `data`, the server container |
| a feature, from another feature | the other feature's `domain` (its public contract) and the SHARED_KERNEL files | its other `data`, `application`, `presentation` files |
| `src/core` | `src/core` | any feature, except `src/core/di/**` (the composition roots) |
| `src/app` (routes, pages, `_shell`) | anything | |

All of it is an error (`arch/imports`), in `src`, `test` and the scripts the rule covers. Features meet in three places only: another feature's **domain contract** (an interface and its DI symbol), a **composition component** in `src/app/_shell`, and **core**. Never reach into another feature's store: put the interface in the owner's domain and resolve it with `getInjection`.

### The shared kernel

`SHARED_KERNEL` in `scripts/arch/eslint-plugin.mjs` is an allow list of non-domain files that every feature may import, each with a one line reason: the plan store and the plan on screen, the active home, the Home Assistant area list, the sky, the icon drawing, the small controls other surfaces embed. It exists because the plan is what every feature works on, and it is the one place the boundary has exceptions. Policy:

- Add a file only when three or more features need it and moving it to `domain` or `src/core` is not possible (it has React or a store in it). Write the reason beside it.
- To shrink it, move the piece the others need into the owner's `domain` as an interface plus a DI symbol (the owner binds the implementation, the others resolve it with `getInjection`), or, when it has no feature dependency, into `src/core`. Then delete its line and fix the importers: lint lists every one.
- The target is an empty list. A feature never imports a kernel file it does not need just because it is allowed.

## The shell and slots (`src/app/_shell`)

The shell is the one place that imports every feature's presentation and application entries; no feature ever imports it. It holds the composition components (`dashboard.tsx` with `dashboard-panels.tsx`, `use-left-panel.ts`, `use-device-cards.ts`, `use-dashboard-effects.ts`, `lazy-panels.tsx`, `inspector.tsx`; `scene-3d.tsx` and `item-mesh.tsx`; `mode-bar.tsx` with `tools-sheet.tsx`, `tools-grid.tsx`, `tool-tile.tsx` and `tools.registry.ts` (the mode bar and the Tools sheet, fed by the `tools` feature: [tools.md](tools.md)), `compact-strip.tsx` and `glance-strip.tsx` (the two glance strips, sharing `glance-parts.tsx`), `scene-popover.tsx`, `brand.tsx`, `compass-hud.tsx`; `app-root.tsx`, `embed-dashboard.tsx`, `mobile-viewer.tsx` with `mobile-panels.tsx`, `guest-page.tsx` with `guest-scene.tsx`, `command-providers.registry.ts`) and the root effects the layout mounts (`theme-class.tsx`, `viewport-class.tsx`, `crash-screen.tsx`, `open-room.tsx`). Each feature exposes one presentation entry (a Panel, Host or scene part) that the shell mounts. `src/app/layout.tsx`, `page.tsx`, `error.tsx`, `global-error.tsx` and `manifest.ts` stay thin Next entries that mount shell components.

When a feature needs a piece of another feature, the shell hands it in (a slot) instead of the feature reaching for it:

| Feature part | Slot | Filled by |
|---|---|---|
| `scene3d` `Levels` | `ItemMesh` prop (draws one piece of the plan) | `scene-3d.tsx` passes `item-mesh.tsx` |
| `mobile` `MobileApp` | `panels` prop (device cards, climate panel, state polling) and `overlay` | `mobile-viewer.tsx` passes `mobile-panels.tsx` |
| `guests` `GuestEntry` | `scene` prop (the shared home) | `guest-page.tsx` passes `guest-scene.tsx` |
| the command palette | `COMMAND_PROVIDERS` list | `command-providers.registry.ts` lists each feature's provider |

## Dependency injection

Anything with side effects or I/O (database, fetch, Home Assistant, files, timers, the clock when it matters) sits behind an interface in `domain/` and an `@injectable` class in `data/` (or `application/` for store backed services), bound in the feature's module. Pure computation stays a pure function in `domain/*.utils.ts`: no class, no DI.

There is one container, singleton scope, composed lazily (`src/core/di/container.ts`). Two files front it because the browser must never bundle `node:sqlite`:

- `container.ts`: browser safe. Binds only the logger and the home scope, and exports `registerModule` and `getInjection`. A feature module (`<feature>.module.ts`) calls `registerModule(...)` when its file is evaluated; the container loads queued modules on the next `getInjection`. Stores import `getInjection` from here.
- `container.server.ts`: loads the core services (database, http, Home Assistant) and the database ports of the features (`plans-db`, `mobile-db`, `models-db` modules: daily tasks, the setting key rule, the Data panel numbers) and re-exports `getInjection`. Only `route.ts`, server pages and `instrumentation.ts` import it (the `arch/imports` rule refuses it elsewhere). A route also imports the `<feature>.server.module` of every feature it resolves.

Recipe for a feature, using the mobile dashboards as the example (`src/features/mobile`):

1. Interfaces and models in `domain/`: `mobile-dashboards.repository.interface.ts` (the server persistence port, takes a `DbScope`), `mobile-dashboards.usecase.interface.ts`, `mobile-dashboards.http.repository.interface.ts` (the browser port). A type that crosses the wire is a model with its hand written sanitiser (`mobile-dashboard.model.ts`).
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
5. Register: end each module file with `registerModule(MobileModule);` (and `registerModule(MobileServerModule);`). Import the module of any other feature whose symbol your classes inject (`import '@/features/plans/domain/plans.server.module';`), and every file that resolves a symbol imports the module that binds it, listed before the code that resolves at import time. `node scripts/arch/check-di.mjs` (part of `npm test`) fails when one is missing.
6. Store in `application/`: resolves its repository when created, exposes `init()` and `destroy()` actions.
7. Route in `src/app/api/...`: thin.

### The circular import rule

Stores call `getInjection` while their module loads (`create(...)(getInjection(...))`), and the container loads modules whose classes import those stores. When a store sits on a container import cycle it would run before the container exists. So:

- A store must not resolve at import time when a container import can cycle back to it. Resolve lazily (inside an action or a function the first call runs) or compose the dependency without the container.
- A service that every persisted store needs while loading is composed in a runtime in `src/core/di`, not resolved: `document-sync.runtime.ts` builds the one `PlanSyncService` with `new`, and `PlansModule` binds that same instance for code that resolves it. Optional collaborators (the pending uploads) are looked up when needed, inside a `try`.
- Lint cannot see this: when a store fails at start with "no matching binding" or an undefined import, look for the cycle first.

### Performance rules

The refactor once made every file that called `getInjection` (every thin route, every hook) drag the whole application into its compile unit: an API route went from 24 to 616 modules, its first dev compile from 0.3 s to 1.5 to 12 s, and the production server read 3x more JavaScript. The rules that keep it fast (measured in `docs/performance.md`):

- The container is lazy: never `load` a feature module from `container.ts` or `container.server.ts`. A route or a store pulls in only the modules it imports.
- A route imports `container.server` plus the `.server.module` of the features it uses, nothing else from the other features.
- A core port that takes `@multiInject @optional` adapters (daily tasks, setting key guards, info contributors) is fed by a small `<feature>-db.module.ts` that `container.server.ts` loads with the core, never by the feature's big server module: an optional port with no adapter fails silently.
- No `getInjection` in a component body, a hook body, a `useFrame` callback or a store selector (`arch/no-di-in-render`, an error): resolve at module scope, in an action, an effect or an event handler, or cache the service in a module level variable.
- Keep heavy panels behind `dynamic()` in `src/app/_shell/lazy-panels.tsx`; do not import a panel statically from the shell.
- Check a new module with `esbuild` or `next build`: the modules reachable from one route should stay in the low hundreds.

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

`http.handle` does the same-origin check, the rate limit (`{ write: true }` for changes, `{ heavy: true }` for a backup import, `{ connect: true }` for a typed Home Assistant address), turns an `HttpError` into its plain reply `{ error, code }` and anything else into a 500 that leaks nothing. The URL and the reply shape of a route are a contract and never change with a refactor.

A route is a shell and nothing else:

- it resolves its use case (and `IHttpService`) with `getInjection` from the server container, and shapes the HTTP reply (`http.reply`, `http.replyRaw`, a `Response` for bytes or a stream);
- bodies are read through the service (`http.readJson(req, max)`, `http.readBytes(req, types, max)`, `http.requireType`), so the 415, 413 and 400 refusals are the same everywhere; the cap is a domain constant;
- `http.refuse(req)` (same-origin, optionally the write rate limit) is kept for the routes that have no database scope: Home Assistant, site, icons, guests, models, polyhaven, sky. A route that works on the database always goes through `http.handle`;
- no `node:` import, no SQL, no `fetch`, no `process.env`, no business rules: that is the use case. `page.tsx`, `layout.tsx` and `error.tsx` render a composition component from `_shell`.

### A browser repository and a store

The browser never sees SQLite. Its repository is an HTTP client behind an interface, with the caching and sanitising the old clients did; a store resolves it:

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

`src/core` never imports a feature, so when core needs something only a feature knows, it defines the port and the feature binds the adapter:

| Port (core) | Symbol | Bound by | Adapter |
|---|---|---|---|
| `IHomeScope` (which Home Assistant is on screen: `current`, `headers`, `onChange`, `whenKnown`, `pin`) | `HA_TYPES.HomeScope` | homes | `HomeScopeService`; core code asks through `haFetch` and `ha-home.utils.ts` |
| `IDocumentSync` (the `StateStorage` of every persisted store, local copy instant, server copy current) | `PLANS_TYPES.PlanSync` (the instance composed in `document-sync.runtime.ts`) | plans | `PlanSyncService` |
| `IPendingUploads` (files only this browser still has: `retryPending`, `syncModels`) | `DB_TYPES.PendingUploads` | models | the model store (`MODELS_TYPES.ModelStore`); optional |
| `ISettingKeyGuard` (refuses a setting key before it is written) | `DB_TYPES.SettingKeyGuard` | plans | `PlanSettingsKeyGuard` (`housey-plan.<id>` only for a plan that exists) |
| `IDbInfoContributor` (numbers of the Data panel and the newest change) | `DB_TYPES.InfoContributor` | plans, models | `PlansDbInfoAdapter`, `ResourcesDbInfoAdapter` |
| `DB_TYPES.DailyTask` (a job of the daily tick, after the backup) | `DB_TYPES.DailyTask` | any feature with rows to purge | `mobile-purge.service.ts`, `plans-purge.service.ts` |
| `ICommandProvider` (`blocks(ctx)`, optional `modes`, optional `watch`) | the `COMMAND_PROVIDERS` list in `_shell` | every feature with palette rows | `<feature>CommandProvider` in `application/*-commands.utils.ts` |

Core takes the adapters with `@multiInject(...) @optional()`, the way `DatabaseService` takes `DB_TYPES.DailyTask`, so a build without the feature still works. The same rule decides where a shared file lives: no feature import and no I/O dependency on one means `src/core` (`Sheet`, `Sparkline`, `DataBits`, `DisplayHint`, `GraphicsNotice`, `useReportInset`); it reads one feature's data, so that feature owns it (`useSeries` in live, `useItemIcon` in mdi-icons, the area store in devices); it composes several features, so it is a shell component (the Data, Display and Graphics panels, `use-hotkeys.ts`).

## Testing

Vitest (`npm run test:unit`), tests in `test/` mirroring `src/`, static imports, `@/` and `@test/` aliases.

- **Fakes** (`*.fake.ts`) implement a domain interface in memory and extend `FakeBase<keyof IThing>` (`test/support/fake-base.ts`), which gives `failNext(method, error?)`, `holdNext(method)` (returns `release`, to observe loading states) and `callsTo(method)`. They behave like the real thing: ids are generated, lists keep the real order, state is replaced, never mutated.
- **Fixtures** (`*.fixture.ts`) build domain data: `makeMobileDashboard(overrides)`. Captured service answers are `*.fixture.json`.
- **Stores** resolve their dependencies with `getInjection`, so a test replaces the container once and binds the fakes before it imports the store:
  ```ts
  vi.mock('@/core/di/container', async () => (await import('@test/core/di/container.fake')).containerModule);

  async function load() {
    vi.resetModules(); // a fresh store per test
    const client = bindFake<IMobileDashboardsClient>(MOBILE_TYPES.DashboardsClient, new FakeMobileDashboardsClient());
    return { client, ...(await import('@/features/mobile/application/mobile-dashboards.store')) };
  }
  ```
- **SQLite repositories** run on a real throwaway database: `tempDb()` from `test/core/services/db/test-db.harness.ts` gives a migrated file, and a small `DatabaseService` double (`database.service.fake.ts`) hands it out for any scope.
- **Routes**: `test/app/api/**/route.test.ts` call the exported handlers directly with `routeRequest()` and `useRouteDatabase()` from `test/app/api/route.harness.ts` (a throwaway migrated database, the real container). Cover per route family: the success status and `cache-control: no-store`, the cross-site refusal (403, `CROSS_SITE`), the 415 and 413 body refusals, the 429 of the rate limit, and the `X-Housey-Test` scope (a bad token is 400). Do not stub the use case in a route test: the route and the use case together are what the URL promises.
- **HTTP repositories** run against a stubbed `fetch` (`vi.stubGlobal('fetch', ...)`) that returns the wire shapes. **Use cases** run on fake repositories. The Home Assistant service has `home-assistant.service.fake.ts`.
- Assert behaviour: inputs to outputs, boundaries, errors, state transitions, escaping. Not wiring, not mock echoes, not wording. No wall clock sleeps (inject a clock), no real network or Home Assistant, files only in a temp folder, never `data/housey.db`.
- `test/coverage-exclusions.ts` lists the only files the coverage report skips (types, interfaces, module wiring), each with the reason. The catalog golden test (`test/features/catalog/domain/catalog-bounds.utils.test.ts`) guards saved plans.

## Commands

| Action | Command |
|---|---|
| Dev server | `npm run dev` |
| Typecheck (TypeScript 7, native) | `npm run typecheck` |
| Lint, errors only | `npm run lint` (`lint:all` also shows the warnings, `lint:fix` fixes) |
| Format | `npm run format -- <paths>` and `npm run format:check` (docs, json and the frozen files are in `.prettierignore`) |
| Unit tests | `npm run test:unit` (`test:watch`, `test:coverage`) |
| Everything dependency free (style rules, doc paths, arch and add-on scripts, python helper, Vitest) | `npm test` |
| Typecheck + lint + tests | `npm run check` |
| Style rules (dashes, emojis, extensions) | `node scripts/arch/check-style.mjs` |
| Doc paths exist | `node scripts/arch/check-docs.mjs` |
| Feature table below | `npm run arch:status` (`-- --write` rewrites it) |
| Move files and fix references | `node scripts/arch/move.mjs <map.json> [--dry] [--check]` |

Tooling notes: `typescript` in `package.json` is the JavaScript API build (`@typescript/typescript6`) because typescript-eslint and the codemod need the compiler API; the native TypeScript 7 is installed as `typescript7` and runs `npm run typecheck` in a couple of seconds. The unit tests need no browser. There is no end to end suite yet.

## Features

<!-- STATUS:BEGIN -->
| feature | files | lines | what |
|---|---|---|---|
| advisor | 45 | 3895 | The energy advisor: prices, forecast, reminders. |
| alerts | 34 | 2407 | Alarm focus, banners and beeps. |
| ambient | 21 | 3543 | Ambient life: vacuum map and drive, pets, critters, smoke. |
| anomaly | 29 | 2545 | Home health: unusual behaviour found in history. |
| appliances | 54 | 5496 | Appliance cards: curtains, laundry (washdata), pressure. |
| arrival | 11 | 2435 | The arrival scene: lights and sounds when you come home. |
| assist | 18 | 1135 | Assist voice and text conversation. |
| automations | 23 | 2221 | Creating Home Assistant automations from the plan. |
| backup | 35 | 3109 | Export everything and Import everything: one zip with plans, pieces, models, pictures, mobile dashboards and preferences. |
| calendar | 27 | 2931 | The calendar panel and its events. |
| cars | 66 | 16474 | Procedural cars: designs, builder, models, paint, energy ring. |
| catalog | 174 | 41691 | Furniture, decor and kit catalog, catalog search and drawer, custom catalog items. |
| commands | 20 | 1962 | The command box and the command palette. |
| core | 182 | 13215 | Cross-cutting services, libs and UI primitives (src/core). |
| daylight | 19 | 2934 | Daylight study: sun path, rays, preview. |
| devices | 108 | 12227 | Home Assistant devices as plan items: device cards, entity browser and pickers, the everything panel. |
| energy | 30 | 3372 | Energy flow, energy insights and sources. |
| floor-import | 38 | 4189 | Floor plan import: DXF, SVG, GeoJSON and RoomPlan drawings, preview, snapping and north. |
| floor-photo | 24 | 1983 | Making a floor from a photo. |
| garden | 45 | 9838 | Garden elements: fences, gates, lights, play kits, studio garden, railings, lines. |
| guests | 45 | 2812 | Guest links, guest view and the guest API. |
| health | 34 | 4618 | Health of the people in the home: Apple Health and other health sensors found by name, rings, trends, sleep, privacy. |
| homes | 21 | 1356 | Several Home Assistant homes: connections, home switcher, home names. |
| live | 38 | 5224 | The Live view: layers, live bar, live data, heat map, statistics. |
| lovelace | 274 | 40011 |  |
| maintenance | 22 | 2295 | Maintenance board and reminders. |
| map | 35 | 4069 | Zones and persons map. |
| mdi-icons | 22 | 1529 | The Material Design icon library. |
| measure | 26 | 2160 | Measuring on the plan. |
| mobile | 227 | 33958 | Mobile dashboards: model, cards, templates, viewer and configurator. |
| models | 40 | 2453 | Imported 3D models: search, import, library, rank. |
| occupancy | 19 | 1829 | Who is where: fused presence, radar and phone signals, figures, privacy and radar calibration. |
| offline | 11 | 476 | Offline worker, offline chip and cache. |
| plan-editor | 197 | 21725 | The 2D editor and the 3D edit overlay: tools, gestures, selection, inspector panels, annotations. |
| plans | 111 | 14762 | Plan document model, geometry, levels, rooms, walls, openings, starter plan, saved plans and their versions. |
| polyhaven | 38 | 4980 | Poly Haven: HDRI, materials and models. |
| presence | 13 | 1520 | People as avatars on the plan. |
| replay | 24 | 2175 | History replay and the timeline. |
| routines | 32 | 2770 | The routine finder: habits found in history and their recipes. |
| scene3d | 90 | 9935 | The react-three-fiber scene: meshes, camera, lighting, post effects, roofs, walls, shells. |
| scenes | 28 | 2632 | Scenes and the scene editor. |
| sharing | 13 | 1412 | Sharing plans and packs: export, import, preview. |
| shell | 95 | 11193 | Composition components where features meet (src/app/_shell). |
| site | 124 | 12052 | The surroundings: buildings, terrain, tiles, city, photo, OSM and Overture data. |
| sky | 50 | 5783 | Real sky: sun, moon, stars, planets, ISS, sky gradient and chart. |
| snapshots | 13 | 1422 | Snapshots, images and turntable video. |
| standing-desk | 15 | 1044 |  |
| thermal | 38 | 4695 |  |
| time-machine | 46 | 2750 | The overlay layer registry, the history series and event feed, the layers panel. |
| tools | 8 | 341 | The tool registry: the Tools sheet, mode bar pins and the command palette share one list of tools. |
| trace | 43 | 3315 | Tracing a floor plan from an image. |
| twin-sync | 37 | 4102 |  |
| utilities | 17 | 2538 | Utility lines (water, power, gas) and shut-off safety. |
| utilities-layers | 30 | 3208 | The Electrical, Water, Network and Wi-Fi overlay layers: circuits, leak drill-down, cables and signal survey. |
| vegetation | 45 | 11101 | Plants, trees, lawns, foliage atlases and the seasons. |
| walkthrough | 29 | 3405 | Walking through the home in first person. |
| wall-display | 11 | 913 | Wall display, kiosk and embed shells. |
| weather | 19 | 1685 | Forecast, wind, rain and the weather presentation. |

Total: 2948 files in 57 areas.
<!-- STATUS:END -->

## Coverage

`npm run test:coverage` (v8). Close-out run: statements 90.39%, branches 92.89%, functions 92.64%, lines 90.39%. The thresholds in `vitest.config.ts` are a ratchet at 90 / 92 / 92 / 90 (statements, branches, functions, lines), set just below these numbers: raise them when the lowest areas improve, never lower them. The issue-tracker's 100% gate is not enforced yet. Line coverage per area:

| area | lines % | area | lines % | area | lines % |
|---|---|---|---|---|---|
| app | 12.4 | snapshots | 39.4 | weather | 43.1 |
| scene3d | 72.7 | devices | 77.6 | plan-editor | 77.8 |
| floor-photo | 80.1 | assist | 81.9 | commands | 82.1 |
| trace | 82.6 | mobile | 83.2 | daylight | 86.3 |
| guests | 86.4 | appliances | 86.9 | live | 87.3 |
| sky | 88.2 | measure | 90.2 | presence | 90.2 |
| core | 90.2 | advisor | 91.6 | plans | 92.4 |
| site | 92.5 | energy | 92.6 | polyhaven | 92.6 |
| sharing | 94.0 | calendar | 94.2 | models | 94.3 |
| replay | 94.6 | vegetation | 94.7 | cars | 94.9 |
| homes | 95.2 | maintenance | 95.4 | scenes | 95.6 |
| automations | 96.9 | mdi-icons | 97.2 | garden | 97.4 |
| anomaly | 97.4 | routines | 97.5 | catalog | 97.7 |
| ambient | 98.2 | arrival | 98.5 | walkthrough | 98.5 |
| alerts | 98.8 | utilities | 99.2 | map | 99.2 |
| offline | 100 | wall-display | 100 | | |

## Known backlog

- **Features below 85% lines**: app 12.4 (route shells and shell components are out of scope, as in the reference), snapshots 39.4, weather 43.1, scene3d 72.7, devices 77.6, plan-editor 77.8, floor-photo 80.1, assist 81.9, commands 82.1, trace 82.6, mobile 83.2.
- **Files over 300 lines**: 140 (a lint warning, `npm run lint:all 2>&1 | grep max-lines` lists them). Catalog 36, vegetation 13, garden 12, cars 11, mobile 10, devices 7, plans 7, shell 5, the rest 1 to 4 each. Many are data tables (catalog pieces, car designs, plant species); the logic files and components to split first are the largest ones (`plans.store.ts`, `advisor-panel.tsx`, `live-layers.tsx`). Split by responsibility when touching them, not mechanically.
- **Hook dependency warnings**: 58 `react-hooks/exhaustive-deps` (scene3d 20, shell 8, plan-editor 6, garden 5, site 5, vegetation 5, others fewer) and 14 `@next/next/no-img-element`. Review each when touching the file: fix the dependency list, or say why it is left out.
- **No Zod.** The wire models keep their hand written validators and sanitisers on purpose: no new dependency, and they clamp and default instead of rejecting a saved plan. A schema library would change what an old plan loads as.
- **`http.refuse` stays** for the routes that have no database scope (Home Assistant, site, icons, guests, models, polyhaven, sky): they need the same-origin check and the write rate limit but no `DbScope`.
- **Migration tooling** (`scripts/arch/move.mjs`, `docs/architecture/feature-map.json`, `docs/architecture/wave-playbook.md`) stays as a record and for future moves; retire it when no move is planned.
