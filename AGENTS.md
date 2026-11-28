# Doshy: context for agents and contributors

Isometric Home Assistant dashboard and home design tool: Next.js 16, React 19, react-three-fiber, zustand, strict TypeScript, SQLite (`node:sqlite`), Inversify for dependency injection, Vitest for tests.

- Run: `npm run dev`; verify with `npm run check` (typecheck with the native TypeScript 7, lint, then style rules, add-on script tests, the Python helper tests and Vitest). Do not run `next build` while `next dev` is running.
- Architecture, naming and import rules (enforced by lint), the DI and testing recipes, how to migrate a feature and the status table: [docs/architecture.md](docs/architecture.md). Contribution rules (plan compatibility, catalog golden test, quality tiers, theme tokens, DB migrations, secrets): [CONTRIBUTING.md](CONTRIBUTING.md). Docs index: [docs/README.md](docs/README.md).
- New code goes in `src/features/<feature>/{domain,data,application,presentation}` or `src/core`; `src/lib`, `src/components` and `src/app/api` hold the code that has not moved yet (rules are warnings there). Move a feature with `node scripts/arch/move.mjs --feature <name>` (never with plain `mv`).
- Tests live in `test/` and mirror `src/`: `src/features/x/data/y.ts` is tested by `test/features/x/data/y.test.ts`; imports use `@/` (src) and `@test/` (test); fakes `*.fake.ts` and fixtures `*.fixture.ts` sit at the mirror path of what they stand in for.
- No em or en dashes and no emojis anywhere (code, comments, strings, docs); `npm test` checks it.
- `data/`, `.env*`, `housey-plan.json` and `ref-img/` are the maintainer's local files and are git-ignored: never edit, commit or delete them. `data/housey.db` is real data: send `X-Housey-Test: <8-32 chars [a-z0-9]>` on every `/api/db/*` request when testing.
- Do not edit `src/features/catalog/domain/catalog-bounds-golden.json`, `STARTER_VERSION` semantics, existing catalog kind ids or `Def` sizes: saved plans depend on them.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
