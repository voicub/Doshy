# Wave playbook (for the agents migrating features)

Read `docs/architecture.md` first (layout, naming, DI recipe, test recipe, import boundaries), then the pilot features as worked examples: `src/features/mobile`, `src/features/map`, `src/features/weather` and their tests in `test/features/`. The reference project (read only) is `/Users/voicubabiciu/Vault/projects/issue-tracker`.

## Ground rules

- Work only in the worktree `/Users/voicubabiciu/Vault/projects/doshy-arch` (branch `arch/clean-architecture`). Never touch `/Users/voicubabiciu/Vault/projects/housey-dashboard` (the owner's running app) and never use port 3000. Do not run `next dev` (one shared dev server is started by the lead for browser checks); verify with `npm run typecheck`, `npm run lint`, `npx vitest run test/features/<feature> test/core`, and `npm run check` at the end.
- Behaviour must stay identical: this is a refactor. Saved plans keep loading, `catalogBounds.golden.json` is never edited, DB migrations are never edited, API URLs and reply shapes do not change, CSS class names and visuals do not change, no new dependency.
- Several agents work at the same time on disjoint feature sets. Only edit files that belong to YOUR features (rows of `docs/architecture/feature-map.json`) plus the import specifiers the codemod rewrites in other files. A shared file ("hot spot" in `docs/architecture.md`) is edited only by its owner; if you need a change in one, message the owner (`write agent://<Name>`) with the exact change, or make the smallest additive edit after re-reading the file right before editing.
- ALWAYS move files with the codemod, never with `mv`: `node scripts/arch/move.mjs --feature <name> --dry`, then without `--dry`. It takes the repo lock, updates every importer, and moves the mirrored test. Fix the feature map rows first when a row is wrong (low confidence rows especially): edit `docs/architecture/feature-map.json` for your feature only.
- Do not commit. The lead commits after each wave. Keep the tree green: run `npm run typecheck` after each move batch.
- Style: kebab-case dotted filenames, PascalCase component exports, `@/` imports without extensions, no `any`, no em or en dashes and no emojis anywhere (code, comments, docs), files about 300 lines (warning only, split when natural).
- Add the tests the layering needs: a fake for every repository or use case interface (`test/features/<f>/.../*.fake.ts` extending `FakeBase`), fixtures for models, tests for use cases, stores (on fakes) and repositories (on a fake database or fetch). Existing tests move with their files and keep passing. Prefer converting `assert` to `expect` only in files you touch heavily.

## Per feature recipe

1. Review the feature map rows for the feature (`node scripts/arch/status.mjs`, `feature-map.json`), fix wrong rows, decide the layers:
   - `domain/`: types and models, pure logic (`*.utils.ts`), interfaces (`I*Repository`, `I*UseCase`, `I*Gateway`), Symbols (`*.types.ts`), module (`*.module.ts`; a browser module and, when the feature has server code, a `*.server.module.ts`).
   - `data/`: `@injectable` implementations: SQLite repositories and Home Assistant gateways (server), HTTP clients (browser), use cases.
   - `application/`: zustand stores with `actions.init()/destroy()`, hooks.
   - `presentation/`: components and their CSS.
2. Pure code with no I/O stays plain functions in `domain` (no DI). Anything with I/O (database, fetch, WebSocket, files, timers, localStorage, `navigator`) is behind an interface and an `@injectable` class; stores resolve with `getInjection`.
3. Server routes become thin shells in `src/app/api/**` (resolve the use case through the server container, call `HttpService.handle` as the pilot does) and keep their URL and reply.
4. Cross-feature access goes only through the other feature's `domain` contract, a shared kernel file named in the hot spot table, or `src/app/_shell`. Replace direct imports of another feature's store or component with a domain interface bound by the owner, or a prop or slot composed in the shell.
5. Register the DI modules in `src/core/di/container.ts` / `container.server.ts`.
6. Run `node scripts/arch/move.mjs --feature <name>`, fix what the lint boundary rules report, run `npm run typecheck && npm run lint && npx vitest run`.
7. Update `docs/<feature>.md` paths and run `npm run arch:status -- --write`.

## Reporting

Report: features moved (files, lines), DI modules and interfaces created, tests added (count), contracts other features now depend on (names, files), hot-spot decisions taken, anything left in the legacy folders and why, and the commands you ran with their results. If you hit an HTTP 429 or usage limit wait and retry; if you cannot finish leave the tree green and say exactly what remains.
