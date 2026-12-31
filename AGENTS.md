# Doshy: context for agents and contributors

Isometric Home Assistant dashboard and home design tool: Next.js 16, React 19, react-three-fiber, zustand, strict TypeScript, SQLite (`node:sqlite`), Inversify for dependency injection, Vitest for tests.

## Commands

| Action | Command |
|---|---|
| Dev server | `npm run dev` (port 3000; do not run `next build` while it runs) |
| Build, start | `npm run build`, `npm start` |
| Typecheck (native TypeScript 7) | `npm run typecheck` |
| Lint | `npm run lint` (errors only), `npm run lint:all` (with warnings), `npm run lint:fix`, `npm run lint:fast` (cached: 2 s on a second run instead of 45, but re-run `npm run lint` after changing `scripts/arch/eslint-plugin.mjs`) |
| Format | `npm run format -- <paths>`, `npm run format:check` |
| Unit tests | `npm run test:unit`, `npm run test:watch`, `npm run test:coverage` |
| Style rules, doc paths, arch and add-on script tests, Python helper, Vitest | `npm test` (also `node scripts/arch/check-style.mjs`, `node scripts/arch/check-docs.mjs`) |
| Everything before a change goes in | `npm run check` (typecheck, lint, `npm test`) |
| Feature table of the architecture doc | `npm run arch:status` (`-- --write` rewrites it) |
| Version sync (add-on, integration) | `npm version` runs `scripts/sync-version.mjs` |
| Bundle budget (client JS and CSS of a production build) | `npm run check:bundle` (also part of `npm test`; skipped when there is no build newer than the sources); measure and attribute: `docs/performance-load.md` |
| Native Lovelace card bundle | `npm run build:cards` writes `custom_components/doshy/www/cards/doshy-cards.js` (commit it; `npm test` fails when it is stale); `npm run test:cards-browser` sweeps the fake Lovelace page in Chrome (docs/lovelace-cards.md) |

## Architecture

Every file lives in `src/features/<feature>/{domain,data,application,presentation}`, `src/core` (cross-cutting, never imports a feature) or `src/app` (Next.js shells and `src/app/_shell`, the components where features meet). The pre-migration lib and components folders are gone. Layer and feature boundaries, names, the Inversify recipe (browser and server containers, ports core defines and features bind, the circular import rule), the route recipe, coverage and the known backlog: [docs/architecture.md](docs/architecture.md). The rules are lint errors (`npm run lint`); every path a doc or comment names must exist (`scripts/arch/check-docs.mjs`). Contribution rules (plan compatibility, catalog golden test, quality tiers, theme tokens, DB migrations, secrets): [CONTRIBUTING.md](CONTRIBUTING.md). Docs index: [docs/README.md](docs/README.md).

- Anything with I/O (database, fetch, Home Assistant, files, timers) sits behind an interface in `domain/` with an `@injectable` class in `data/`; pure logic is a function in `domain/*.utils.ts`. Routes are thin: `getInjection` a use case, shape the reply, `http.handle` for same-origin, rate limit and the database scope.
- Imports use `@/` (src) and `@test/` (test), never `../` and never a file extension. Names are kebab-case with a role (`mobile-dashboards.repository.ts`).
- No new dependencies, and no Zod: the wire models keep their hand written validators.
- No em or en dashes and no emojis anywhere (code, comments, strings, docs); `npm test` checks it.

## Testing

- Vitest, in `test/` mirroring `src/`: a source file is tested by the same path under `test/` with `.test.ts` (`src/features/mobile/data/mobile-dashboards.http.repository.ts` by `test/features/mobile/data/mobile-dashboards.http.repository.test.ts`).
- Fakes (`*.fake.ts`, built on `test/support/fake-base.ts`) implement a domain interface in memory; fixtures (`*.fixture.ts`) build data; harnesses (`*.harness.ts`) drive a service. Stores are tested on fakes bound through `@test/core/di/container.fake`.
- The database service runs on a real throwaway SQLite file (`tempDb()` in `test/core/services/db/test-db.harness.ts`); the Home Assistant service on `home-assistant.service.fake.ts` or a stubbed `fetch`. No real Home Assistant, no network, no wall clock sleeps, files only in a temp folder.
- Route tests call the exported handlers with `routeRequest()` and `useRouteDatabase()` (`test/app/api/route.harness.ts`) and cover the success reply, the cross-site refusal (403), body refusals (415, 413), the rate limit (429) and the `X-Housey-Test` scope.
- Same-origin rule: every `/api/*` handler refuses cross-site requests (`http.handle` or `http.refuse`). `data/housey.db` is real data: send `X-Housey-Test: <8-32 chars [a-z0-9]>` on every `/api/db/*` request when testing by hand, and never touch `data/` from a test.
- There is no end to end (Cypress or Playwright) suite yet. Coverage is a ratchet (90 statements and lines, 92 branches and functions), not the 100% gate of the reference project.

## Rules

- `data/`, `.env*`, `housey-plan.json` and `ref-img/` are the maintainer's local files and are git-ignored: never edit, commit or delete them.
- Saved plans keep loading: do not edit `src/features/catalog/domain/catalog-bounds-golden.json`, `STARTER_VERSION` semantics (`src/features/plans/domain/starter-plan.utils.ts`), existing catalog kind ids or `Def` sizes (golden test: `test/features/catalog/domain/catalog-bounds.utils.test.ts`).
- Graphics detail comes from the quality tiers (`knobs()` in `src/core/lib/quality.store.ts`); HUD colours come from theme tokens (`src/app/theme-tokens.css`, [docs/themes.md](docs/themes.md)); secrets (`HA_TOKEN`, `SKETCHFAB_TOKEN`, `POLY_PIZZA_KEY`) stay on the server.
- Lifecycle and memory ([docs/lifecycle-memory.md](docs/lifecycle-memory.md)): a store, hook or service that owns a long-lived resource (poll, timer, listener, observer, object URL, GPU object) or large state (series, findings, rows, images) starts it from the effect of the screen that needs it and releases it on unmount (`init()` / `destroy()`, or the store's own `close()` / `release()`, which also resets the large state); several consumers share one owner through `createRetainer` (`src/core/utils/retainer.utils.ts`); an answer that arrives after `destroy()` must not open a resource or write state (a generation counter per store); only the small session set (plan and undo, settings, quality, guest state, HA mirror, catalog index) may live all session; module level caches have a cap and a release hook; panels load lazily with `next/dynamic`. `test/core/lifecycle/lifecycle-rule.guard.test.ts` fails when a file outside its reviewed list opens one of these resources without releasing it; new stores get a `*.lifecycle.test.ts` on `test/core/lifecycle/store-lifecycle.harness.ts`. Do not hide a memory problem behind `--max-old-space-size` or a container cap, and keep `experimental.turbopackFileSystemCacheForDev` on (Turbopack's garbage collection needs it).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
