# Contributing

## Run it

```bash
cp .env.example .env.local   # HA_URL and HA_TOKEN at least
npm install
npm run dev                  # http://localhost:3000
npm run check                # typecheck + lint + all tests: run before every change goes in
```

Other scripts: `npm run typecheck` (native TypeScript 7), `npm run lint` (`lint:all` shows the warnings, `lint:fix`), `npm run format -- <paths>`, `npm test` (style rules, doc paths, script tests, the Python helper, Vitest), `npm run test:unit`, `npm run test:watch`, `npm run test:coverage`, `npm run arch:status`, `node scripts/arch/check-docs.mjs`, `npm run build`, `npm start`. Node 22.13 or newer (the database uses `node:sqlite`).

## Where things live

| folder | what |
|---|---|
| `src/features/<feature>/` | One folder per feature with four layers: `domain/` (interfaces, models, pure logic, DI symbols and modules), `data/` (SQLite and HTTP repositories, Home Assistant gateways, use cases), `application/` (zustand stores and hooks), `presentation/` (React components and their css). |
| `src/core/` | Cross-cutting code that never imports a feature: the DI containers, the database, http, Home Assistant and logger services, theme, quality, viewport, small utils and UI primitives. |
| `src/app/` | Next.js App Router shells only: pages, layouts and `route.ts` handlers that resolve a use case and shape the HTTP reply; `src/app/_shell/` holds the components where features meet. |
| `test/` | Vitest tests mirroring `src/`, plus `*.fake.ts`, `*.fixture.ts`, `*.harness.ts` and `test/support/`. |
| `docs/` | Feature and operations docs, indexed in [docs/README.md](docs/README.md). |
| `public/` | PWA icons. No third-party 3D models are bundled. |

The boundaries between layers and features (domain imports nothing from data, application or presentation; a feature imports another feature only through its domain; core imports no feature) are lint errors everywhere in `src` and `test`; the few exceptions are the `SHARED_KERNEL` allow list. Layout, DI and route recipes, coverage and the known backlog: [docs/architecture.md](docs/architecture.md). Every path a doc or a code comment names must exist: `node scripts/arch/check-docs.mjs` (part of `npm test`) fails otherwise.

## Rules the project follows

- **Follow the architecture** ([docs/architecture.md](docs/architecture.md)): anything with side effects or I/O (database, fetch, Home Assistant, files, timers) sits behind an interface in `domain/` and an `@injectable` implementation bound in the feature module; pure computation stays a pure function in `domain/*.utils.ts`. Routes stay thin: resolve a use case with `getInjection` and shape the reply. Imports use the `@/` alias, never `../` and never a `.ts` extension. Names are kebab-case with a role suffix (`mobile-dashboards.repository.ts`); lint tells you.
- **No new npm dependencies** without a very good reason; check whether three, drei, zustand, inversify or the standard library already do it. There is no Zod: keep the hand written sanitisers and validators as domain models.
- **Tests**: Vitest, in `test/` at the mirror path of the source (`src/features/mobile/data/mobile-dashboards.http.repository.ts` is tested by `test/features/mobile/data/mobile-dashboards.http.repository.test.ts`), static imports, `@/` and `@test/` aliases. Fakes (`*.fake.ts`) implement a domain interface in memory, fixtures (`*.fixture.ts`) build data; stores are tested on fakes through `@test/core/di/container.fake`, repositories on a throwaway database or a stubbed `fetch`. A test should fail when a user-visible behaviour, boundary, invariant or past regression breaks. Do not pin wording, incidental defaults or implementation details; do not assert only "does not throw"; no wall-clock sleeps (inject a clock), no real network or Home Assistant (inject `fetch`), write files only in a temp dir. Coverage is a ratchet (`npm run test:coverage`, thresholds in `vitest.config.ts`: 90 statements and lines, 92 branches and functions); do not lower it, see the coverage table in the architecture doc.
- **Saved plans must keep loading.** Plans are stored as JSON in the browser and in the database; never rename an existing catalog kind id, never change a `Def` size (`w`, `d`, `h`), never repurpose a stored field. New plan fields are optional and read with a default. Changing the starter flat means bumping `STARTER_VERSION` in `src/features/plans/domain/starter-plan.utils.ts` deliberately.
- **Catalog bounds golden test**: `test/features/catalog/domain/catalog-bounds.utils.test.ts` compares each kind's size and silhouette to `src/features/catalog/domain/catalog-bounds-golden.json`. A catalog edit that fails it changes how already-saved plans look: fix the edit, not the golden file.
- **Graphics quality tiers** (`src/core/lib/quality.store.ts`): every realism feature reads its numbers from `knobs()` for the current tier (Eco ... Ultra) so it scales down on weak devices (a Raspberry Pi is a target). Do not hard-code a detail level in the scene; add a knob.
- **Lifecycle and memory** ([docs/lifecycle-memory.md](docs/lifecycle-memory.md)): whatever you add that opens a poll, timer, listener, observer, object URL, worker or GPU object, or holds large state, must be released with the screen that needs it (`init()` / `destroy()`, a generation counter so a late answer writes nothing, `createRetainer` when several components share it) and gets a `*.lifecycle.test.ts` on `test/core/lifecycle/store-lifecycle.harness.ts`; a module level cache needs a cap. `test/core/lifecycle/lifecycle-rule.guard.test.ts` fails on an unreviewed resource: fix it in the file, or add it to `test/core/lifecycle/lifecycle-allow-list.fixture.ts` with the reason.
- **HUD colours come from theme tokens** (`src/app/theme-tokens.css`, [docs/themes.md](docs/themes.md)): in CSS and inline styles use `var(--text)`, `rgb(var(--accent-rgb) / .2)` and friends, never a hex or `rgba(...)` literal, so every theme (including the light one) can recolour your UI. Colours stay literal only where they are physical (3D materials, lamps, weather, heat-map palettes, data colours).
- **HUD layers and placement come from variables**, not literals: `z-index` from the ladder in `src/app/layers.css` (`var(--z-panel)`, `var(--z-toast)`, ...), and a floating Live-view piece goes into a slot in the dashboard shell (`src/app/_shell/dashboard.tsx`) (`src/core/components/ui/hud-slots.css`) instead of getting its own `bottom` / `left: 50%`. Hover labels use `data-tip` (drawn above the whole HUD), see [docs/small-screens.md](docs/small-screens.md#layers-and-slots).
- **Database**: schema changes are forward-only migrations in `src/core/services/db/migrations.registry.ts`; never edit a shipped one (migration 4, which introduced several plans, is the pattern: new tables and columns, existing rows moved in the same transaction, a test that migrates a real-shaped file of the previous schema). An existing database is copied to `backups/housey-before-v<N>-<time>.db` automatically before any migration runs, and is never migrated if that copy fails. Every plan function takes the plan's (dashboard) id; the UI says "Plan", code and API say "dashboard". Route handlers (through `http.handle` or `http.api`) must work against the throwaway database when a request carries `X-Housey-Test: <8-32 chars [a-z0-9]>` (development only); use that header for any manual or browser testing so you never touch `data/housey.db`.
- **Absolute paths and Home Assistant ingress**: inside the add-on's sidebar entry Doshy is served under `/api/hassio_ingress/<token>`, and a script in the page (`scripts/ingress-shim.mjs`) prefixes what `fetch`, `<img src>`, `history` and friends are given, so write `fetch('/api/...')` as usual. Two things it cannot reach: `location.assign` / `location.href =` and CSS `url(/...)` set from script take `withBase(...)`, and a path read from `location.pathname` takes `appPathname()` (both in `src/core/utils/base-path.utils.ts`, [docs/home-assistant.md](docs/home-assistant.md)); `test/core/utils/base-path.utils.test.ts` fails on a bare `url(/...)`.
- **Secrets** (`HA_TOKEN`, `SKETCHFAB_TOKEN`, `POLY_PIZZA_KEY`) are read on the server only and never sent to the browser.
- **TypeScript is strict** (plus `noUnusedLocals`, `noUnusedParameters`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`). No `any` and no `ReturnType<typeof fn>` (lint errors); narrow or validate data from Home Assistant, storage, the database and the network instead of casting it.
- Files stay under about 300 lines and functions short (a lint warning, see the backlog in the architecture doc; do not split mechanically); comments say why, not what. No em or en dashes and no emojis anywhere (`npm test` checks it).

## Dependencies

Runtime dependencies are `next`, `react`, `react-dom`, `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `@phosphor-icons/react`, `geist`, `zustand`, `inversify` and `reflect-metadata`; all are imported by the code. Versions use caret ranges and `package-lock.json` is the pin: commit it with any dependency change, and review `npm audit` before releasing.

Development tools: Vitest (and its v8 coverage), ESLint with typescript-eslint, `@next/eslint-plugin-next` and `eslint-plugin-react-hooks`, Prettier, esbuild (bundles the database worker test), and two TypeScript builds: `typescript` is the JavaScript API (`@typescript/typescript6`, needed by typescript-eslint and the codemods) and `typescript7` is the native compiler that runs `npm run typecheck`.

## Credits

Data and licences of third-party services are listed in [CREDITS.md](CREDITS.md); keep it current when a data source changes.
