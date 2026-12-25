# Performance: bundle, first load, dev experience, offline

Audit of the production client bundle, the first screen, the offline shell and the developer loop, with the fixes that measured better. Runtime (3D, React commits) is in [performance-runtime.md](performance-runtime.md), the server in [performance-server.md](performance-server.md), the earlier module work in [performance.md](performance.md).

## Method

- Production build in a throwaway git worktree (`git worktree add /tmp/x HEAD`, `node_modules` cloned), `next start` on a free port, the owner's plan from a COPY of the database (`VACUUM INTO`), automation off, no Home Assistant (the page shows "unreachable", which is the same for before and after). Home Assistant polling is therefore not in these numbers.
- `scripts/perf/load-bench.mjs`: private headless Chrome over the DevTools protocol, no dependencies. Per run a fresh profile: a cold visit, a warm reload (HTTP cache plus the service worker), optionally an offline reload. Reports requests, wire and decoded bytes, long tasks, CLS, FCP, LCP, time to the 3D canvas. Medians of 3 runs. `--tier eco|low|medium|high|ultra` pins the graphics tier (software GL, so absolute frame rate means nothing; bytes, request counts and script CPU are the numbers to trust), `--throttle` = 4x CPU plus Slow 4G (1.6 Mbit/s, 150 ms), `--viewport 800x480` (Pi kiosk, the default), `--shot file.png`.
- `scripts/perf/bundle-report.mjs`: attributes every byte of the client JS to a package or a feature by decoding the source maps (`DOSHY_SOURCEMAPS=1 npx next build` writes them, `next.config.ts`), split into "up front" (scripts named by the page's HTML) and "on demand", and, with `--loaded <load-bench json>`, what the cold first visit really downloaded. Deterministic for one build.
- `scripts/arch/check-bundle.mjs` (`npm run check:bundle`, also a suite of `npm test`): budgets in `scripts/arch/bundle-budget.json` taken from the numbers below plus 3 percent. It skips itself (passes) when there is no production build newer than the sources; `--require` makes that a failure, `--update` rewrites the budgets (do it in the commit that changes the bundle on purpose).
- The machine was shared (load average 20 to 230), so wall times moved by a factor of 5 between runs. Quote bytes, request counts and CPU seconds; wall numbers below are marked.

## Findings, by impact

1. **The first screen downloads 5.5 MB of JS (1.8 MB gzip) in 47 scripts, 137 requests.** `ssr: false` page: nothing is rendered by the server, everything the Live view needs is a client chunk. By owner (cold first visit, raw): three 768 KB, the furniture catalog 637 KB (all ~170 kinds, needed synchronously by every item), Phosphor icons 629 KB, Next and React 439 KB, postprocessing + N8AO 380 KB, cars 196 KB (the owner's plan has a car), r3f 172 KB, vegetation 138 KB.
2. **23 identical `GET /api/db/settings` in the first second** (every lazily created persisted store reconciled on its own). On HTTP/1.1 (6 sockets: `next start`, the add-on's ingress) they queued in front of the small chunk that starts the dashboard (a 4 KB chunk waited 250 ms behind them). 35 API requests at boot, 14 after the fix.
3. **Phosphor ships six drawings per icon** (thin, light, regular, bold, fill, duotone); the app uses four. 524 icon modules, 1.1 MB repeated across lazy chunks.
4. **The post stack was loaded by every tier**, including Eco, which draws straight to the screen and never mounts it (380 KB raw, 155 KB gzip).
5. **Blank screen until the JS runs**: with `ssr: false` the HTML had no content, so first contentful paint equalled "ready": 12.8 s on the low-end preset (4x CPU, Slow 4G).
6. The layout statically imports the wall display, screensaver and display host, which pull the plan store and so the catalog, three and sky into every route: first load JS of `/`, `/view/[token]`, `/m/[id]` and `/_not-found` is 2.4 MB each (23 chunks). For `/` that is needed anyway; for mobile dashboards and guest links it is not (see the plan).
7. `next build` spends half its CPU in its own type check (65 s of 94 s on a quiet machine; 4 min on the loaded one) although CI and `npm run check` type check every commit with the native compiler.
8. Turbopack repeats modules across lazy chunks: 2.6 MB of repeated bytes (1.1 MB Phosphor), none in the first visit (3 KB), so it costs disk and the service worker's cache, not the first load.
9. Compression is gzip. Brotli (quality 9) on the first-visit JS is only 7.4 percent smaller (1.57 MB to 1.45 MB): not worth a precompression step.
10. Import cycles (14, `graphify-out/GRAPH_REPORT.md`): 12 go through `core/di/container.ts` and are the documented circular import rule of [architecture.md](architecture.md) (lazy composition); 2 are presentation cycles (`mobile` card-body/embed-card/tab-grid, `cars` car-auto/car-model-finder/car-finder-search). None changes the bundle; left alone.

## Fixed (before and after, same method)

All Eco, 800x480, medians of 3, cold visit unless noted. BEFORE = `1fce2c0`.

| Measure | BEFORE | AFTER | Change |
|---|---|---|---|
| requests, first visit | 137 | 114 | -17 % |
| API requests, first visit | 36 | 14 | -22 |
| `/api/db/settings` | 23 | 1 to 2 | |
| JS on the wire (gzip) | 1.80 MB | 1.52 MB | -16 % |
| JS decoded | 5.49 MB | 4.77 MB | -13 % |
| scripts | 47 | 46 | |
| first load JS of `/` (build manifest) | 2,367,761 | 2,330,338 | -1.6 % |
| all static JS | 9.67 MB (179 chunks) | 8.93 MB (171) | -7.6 % |
| throttled (4x CPU, Slow 4G) first paint (FCP) | 12.76 s | 0.93 s | splash |
| throttled time to the canvas (wall, noisy) | 12.8 s | 11.3 s | about -12 % |
| warm reload, JS bytes on the wire | 0 | 0 | |
| `next build` CPU, Docker (type check skipped) | 194 s | 92 s | -52 % |

Medium tier (post stack still needed): JS wire 1.80 to 1.72 MB, decoded 5.49 to 5.20 MB, requests 142 to 119. Screenshots of Eco and Medium before and after looked identical (same file size within 0.1 %, icons rendered).

What changed:

- `src/features/plans/application/plan-sync-reconcile.service.ts`: overlapping reconciles share one `fetchSettings` (`singleFlight`, in flight only, nothing cached over time so an own save is never hidden). Test in `plan-sync-engine.test.ts` (4 calls without the fix, 1 with).
- `src/app/_shell/scene-3d.tsx`, new `src/features/scene3d/presentation/studio-env.tsx`: `PostFx` is `lazy` and is started at module load only when the saved tier uses it (`knobsFor(...).fx !== 'none'`); `Studio` moved out of `post-fx.tsx` (the shared kernel entry in `scripts/arch/eslint-plugin.mjs` and [scene3d.md](scene3d.md) now name `studio-env`). Eco never downloads the post stack.
- `next.config.ts` plus `scripts/build/phosphor-weights.loader.cjs`: a Turbopack loader (production browser build only) drops the thin and light entries of every Phosphor icon file (a third of the package: -200 KB decoded, -65 KB gzip in the first visit, -736 KB of all static JS). `scripts/build/phosphor-weights.loader.test.mjs` runs over all 1,500 icon files: exactly regular, bold, fill, duotone remain and the file still parses, so a package update that changes the layout fails `npm test`. Do not use `weight="thin"` or `"light"`.
- `src/app/page.tsx`, `src/app/_shell/app-root.tsx`, `boot-splash.tsx/.css`: the `dynamic` fallbacks are a small theme-token splash that is part of the server HTML: the silhouette of the screen (the strip on top, the rooms rail at the left, the mode bar at the bottom) round the ring and the wordmark (phase 7 of [ux-redesign-plan.md](ux-redesign-plan.md): no script, no data, placed where the real strip, rail and bar will be; no motion under `prefers-reduced-motion` or on Eco, hidden in `?embed=1`). CLS unchanged (0.009).
- `next.config.ts` `typescript.ignoreBuildErrors` only when `HOUSEY_SKIP_BUILD_TYPECHECK=1`, set in the Dockerfile build stage (CI `validate.yml` runs `npm run check`). Plain `npm run build` still checks. Under QEMU for arm64 this is the longest part of the image build.
- `npm run lint:fast` (eslint `--cache`): 45 CPU s uncached, 2.3 CPU s on a second run (the first cached run costs 62). Not the gate: after changing `scripts/arch/eslint-plugin.mjs` run `npm run lint`.

## Tried and reverted

- Starting the dashboard import in `page.tsx` in parallel with `AppRoot` (to drop one round trip): Turbopack then duplicated 317 KB of modules into the first visit (Eco +0, Medium +242 KB raw). Reverted.
- `experimental.turbopackChunking` (`minChunkSize 20000`, `maxMergeChunkSize 60000`, `requestCost 50000`): total static JS 9.2 to 8.1 MB but 78 scripts instead of 47 at first load and the same bytes downloaded. Worse on HTTP/1.1. Not applied.

## Not done (plan, in order)

1. **Catalog by category** (637 KB raw, 209 KB gzip, 12 % of the first visit): `CATALOG[kind]` is read synchronously in hundreds of places; split the geometry builders per category behind an async `ensureKinds(plan)` that the scene awaits, keep a small index (name, category, size) for bounds and picking. The golden bounds test must stay untouched. Effort 3 to 5 days, risk medium. Expected: -150 KB gzip on every first load.
2. **Mobile dashboards and guest links** (`/m/[id]`, `/view/[token]`, 2.4 MB up front): make the layout's wall display, screensaver and display host lazy (client wrapper with `dynamic`, mounted only when a display mode is on) so those routes stop loading the plan store graph. Effort 1 day; measure with `load-bench --url .../m/<id>`.
3. Dashboard-only toolbars imported statically by `dashboard.tsx` (wall, opening, pillar, measure, annotate, utility, circuit, Wi-Fi bars; plan-editor is 126 KB in the first visit): move behind `lazy-panels.tsx`. Effort 0.5 day.
4. Phosphor: 262 icons in the first visit; a hand-picked sprite for the Live view icons would drop another ~300 KB raw.
5. Fonts: GeistMono (71 KB) is preloaded for a handful of numbers; `preload: false` on the mono font trades 71 KB for a font swap on the telemetry bar. Needs a visual decision.
6. 57 small CSS files load per first visit (each lazy component imports its own); Turbopack offers no merge switch.

## Dev experience

CPU seconds (user + sys) of `/tmp` worktree at HEAD; wall times were useless at load 100 to 230.

| | cold | repeat |
|---|---|---|
| `npm run typecheck` (tsc 7, incremental) | 19 CPU s, 2.1 GB | 4.6 CPU s |
| `npm run lint` | 45 CPU s | `lint:fast`: 2.3 CPU s |
| `npm test` vitest, 986 files, `--maxWorkers=4` | 454 CPU s, 0.8 GB | |
| the same with `--pool=threads` | 385 CPU s (-15 %), 1.9 GB | one timing based test flaked under load |
| the same with `--no-isolate` | 10 files fail | not usable |
| `next build` | 194 CPU s (type check about 100) | |

Vitest cost is the import graph per file (collect 160 s of 130 s wall); isolation cannot be turned off. Use `npx vitest run --changed` or `vitest related <files>` in the loop. The `next dev` cold compile and HMR times were not measured in this pass (no `dev-bench` script was written); the earlier numbers in [performance.md](performance.md) (about 1026 modules at first load) stand.

## Offline and PWA

Run for real (it was untested in a browser before): production build, `load-bench --offline`. Cold visit, 3 s for the worker to install, warm reload (99 of 135 requests answered by the worker, 62 KB on the wire for the whole page), then offline reload: the app boots in 2.5 s from the worker, the 39 failing requests are all `/api/*` (the chip path). So the offline start works as [offline.md](offline.md) describes, including "reload once while online" (the worker only controls the page from the second load). Observations: the worker precaches only the scripts the HTML names (23 of 47); the rest are stored when first used. `public/sw.js` and icons are `max-age=0` (revalidated, fine for the worker). `/` is `s-maxage=31536000` with an ETag, static chunks `immutable`. Resources (`/api/db/resources/<id>`, 2 MB car model) are `private, no-cache` with an ETag: revalidated, not re-downloaded (server side, PerfServer's area). HTML pages are never cached by the worker for `/view/*`.

## Not verified

A real Raspberry Pi 7 inch screen, a real phone, real Slow 4G, a real GPU (software GL only), the Home Assistant ingress path, `/m/[id]` numbers, the add-on image build time under QEMU, `next dev` cold compile and HMR.

## Decisions for the lead

- Keep `HOUSEY_SKIP_BUILD_TYPECHECK=1` in the Dockerfile (a local `docker compose --build` then no longer type checks; CI still does).
- Catalog lazy loading is the next big first-load win but touches saved-plan rendering: approve before it is started.

## After the UX redesign (phases 0 to 6)

Measured on a production build of HEAD `7adedd6` against the end of the performance work `b76dab7` (same method as above, tables in [ux-redesign-progress.md](ux-redesign-progress.md), section Verification): first load JS 2,330,467 to 2,244,182 bytes (gzip 741,655 to 719,022), all static JS +2.6 percent (lazy sheets), CSS +1.9 percent, first visit on the wire unchanged (113 requests, 1.52 MB of JS). None of the new shell is in the first-load scripts. The `chunkCount` budget was raised from 177 to 184 (178 chunks, plus 3 percent): the new Tools sheet, Layers sheet, Scene popover and tray are separate lazy chunks, which is the intended direction; the weight budgets did not change.

## After the UX redesign (phase 7, the whole tree)

Measured on a production build of the final tree (commit `0e816cf`): first load JS 2,221,428 bytes (gzip 711,543), down from 2,330,467 (741,655) at the end of the performance work, because the Display, Graphics and Data code left the root layout and now load with the lazy Settings dialog. All static JS is 9,302,230 bytes (gzip 3,082,278) in 193 chunks: the Settings dialog, the state components and the per-panel skeleton chunks are lazy and add about 1.5 percent to the total, none to the first load. The budgets were regenerated with `--update` (measured plus 3 percent): the first-load budgets were tightened (2,400,249 to 2,288,071 bytes, gzip 764,514 to 732,890), the static totals raised (9,199,038 to 9,581,297; gzip 3,038,688 to 3,174,747) and the chunk count raised from 184 to 199. Largest chunk and CSS budgets are unchanged (946,598 and 580,030 measured).

## After the Atelier foundation (visual direction, phase A)

Measured with the same method on a production build of the working tree against a production build of the same commit without it (`561ed2e`), Eco, 800x480, medians of 3, fake Home Assistant, a copy of the owner's database, 'Cold' means an empty profile:

| Measure | BEFORE | AFTER | Change |
|---|---|---|---|
| requests, cold | 114 | 115 | +1 (the font) |
| font bytes on the wire, cold | 141,302 | 192,818 | +51,516: `newsreader-subset.woff2`, 51,216 bytes, the only new file |
| CSS on the wire (gzip), cold | 85,930 | 88,130 | +2,200 |
| JS on the wire, cold | 1,515,986 | 1,516,170 | +184 |
| everything on the wire, cold | 3,895,312 | 3,949,317 | +54,005 (+1.4 %) |
| first contentful paint (cold) | 108 ms | 96 ms | within noise |
| largest contentful paint (cold) | 720 ms | 708 ms | within noise |
| layout shift (cold) | 0.024 | 0.026 | within noise (the display font swaps in over a size-matched fallback) |
| warm reload, font bytes | 0 | 0 | the worker and the HTTP cache answer |

The font is the whole cost: it is preloaded (the wordmark and the strip numerals are on the first screen), so it adds 51 KB to a cold first visit and nothing to a warm one. The offline worker caches it with the other `/_next/static` files; checked for real: a cold visit, a reload so the worker controls the page, then the network switched off and a reload: the page boots from the worker with `Newsreader` loaded (`document.fonts` status `loaded`, the serif numerals visible), and the `load-bench --offline` run boots in 316 ms. The weights of Geist Sans (69 KB) and Geist Mono (71 KB) did not change. Fonts are not part of the budget script; the added 51 KB is within the 120 KB allowance of the visual direction.

Budgets: first load JS of `/` 2,221,879 bytes (was 2,221,428; +451, the theme constants), gzip 711,721, all static JS 9,302,699: all under the existing budgets, unchanged. **Static CSS rose from 580,030 to 589,010 bytes** (+8,980, +1.5 %): two more themes and the `--data` and `--hl-rgb` tokens, the font, type, line, elevation and ornament tokens, and `refined.css`; the other stylesheets did not grow. `cssBytes` was over its budget (583,270), so it was raised on purpose to **606,680** (measured plus 3 %, the rule of the script); everything else stays.

Runtime, idle scenario of `scripts/perf/runtime-bench.mjs` (10 s, software GL, fixture Home Assistant), no regression: style recalculations and layouts per frame are the same (Eco 334 and 339 over 116 and 127 frames, medium 537 and 537 over 537 frames), the frame callback time per frame moved 5.70 to 5.94 ms (Eco) and 15.39 to 15.69 ms (medium) and main thread busy 8.5 to 9.6 % and 87.8 to 89.5 %, all inside the run to run spread of this shared machine; draw calls 1397 to 1444 and 3090 to 3098 per frame are live data. The scene is untouched. The paper grain is a static `background-image` of a panel (rasterised once with it) and is off on Eco; the soft shadows are static box shadows (Eco keeps only the ring, the lit edge and a small contact shadow); the font adds no per frame work.

## After the visual refinement (visual direction, phase B)

Production builds of `4a86890` (before) and the phase B tree (after), `next build` in git worktrees, headless Chrome 150, software GL, 800x480 Eco, `scripts/perf/load-bench.mjs --runs 2`, medians of the cold visit; the machine was heavily loaded, so only counts are trusted.

| | before | after |
|---|---|---|
| first load JS of `/` (raw / gzip) | 2,221,879 / 711,721 | 2,229,872 / 715,172 (+0.4 %) |
| all static JS (raw / gzip) | 9,302,699 / 3,082,462 | 9,320,462 / 3,088,627 |
| largest chunk, chunk count | 946,598, 193 | 946,598, 194 |
| static CSS, raw | 589,583 | **640,456 (+50,873, +8.6 %)** |
| static CSS, gzip (per file) | 158,736 | 166,001 (+7,265, +4.6 %) |
| CSS on the wire, cold | 88,180 | 92,567 (+4,387) |
| JS on the wire, cold | 1,516,170 | 1,519,530 |
| everything on the wire, cold | 3,908,374 | 3,915,858 (+0.2 %) |
| requests, scripts | 115, 42 | 117, 43 |
| layout shift, cold | 0.024 | 0.0235 |
| font bytes | 192,818 | 192,818 (no new file) |

**The CSS budget was raised on purpose, from 606,680 to 656,500 bytes** (measured 640,456 plus 2.5 %). Reason: the refinement writes `font:` shorthands as longhands (`font-family`, `font-size`, `font-weight`, `line-height`, `letter-spacing`, `text-transform` per label rule, about 200 rules), adds hairline, ruled-row and lit-edge declarations on every surface, one new colour file for the wall display and the sheets for the new 404 and guest plates. It is repetitive text: gzip grows 4.6 %, the cold transfer 4.4 KB, and no JS moved to the first load. The ratchet went the other way: numeric `font-size` 330 to 51, `font:` shorthands with a size 607 to 177, radius declarations 161 to 119, numeric z-index 93 to 75, hex literals 76 to 48, `--mono` uses 460 to 0. The next saving, if one is wanted, is a shared small-caps label class in place of the repeated longhands.

Eco: the reset `html[data-lite] * { backdrop-filter: none !important }` compiled to the `-webkit-` declaration only when both were written (the build kept the prefixed twin), and Chrome kept a plain `backdrop-filter` such as the palette scrim's `blur(5px)` on Eco. `lite.css` now writes the plain declaration and the compiler adds the prefix; the compiled rule has both, and the Eco palette scrim is not blurred. No new `backdrop-filter` was added outside floating overlays.

Runtime, idle scenario of `scripts/perf/runtime-bench.mjs` (10 s, 800x500, Eco, software GL, fixture Home Assistant), two alternating runs each: React commits per second 2.0 and 2.0 against 2.0 and 2.0, drawn frames 12.6 and 12.3 per second against 12.4 and 11.8, draw calls per frame 1440 and 1448 against 1438 and 1392, frame callback ms 5.98 and 6.70 against 6.56 and 6.94, main thread busy 9.5 and 10.2 % against 10.1 and 10.1 %, layouts and style recalculations 344 and 328 against 343 and 336 (one per drawn frame in both), DOM nodes 836 and event listeners 6,254 at rest. No regression; nothing adds per frame cost (no animation loops, no new blur, the grain is static and off on Eco). Medium idle, one run: 2.3 commits per second, 13.9 ms frame callback, 3,087 draw calls (the scene is untouched).

## After the Rack Manager

Production builds in git worktrees (`DOSHY_SOURCEMAPS=1 next build`, `scripts/perf/bundle-report.mjs` source maps decoded per source file): HEAD `0e129d5` without the racks and the working tree with them, same machine, same day. The tree also holds other agents' work (walkthrough look, Sketchfab models, Lovelace cards, replay), so the numbers are split by owner of the bytes.

| | HEAD | tree | racks' share |
|---|---|---|---|
| first load JS of `/` (raw / gzip) | 2,252,207 / 722,868 | 2,297,585 / 738,478 | 32,796 / 10,734 |
| all static JS (raw / gzip) | 9,428,989 / 3,130,012 | 9,896,588 / 3,286,184 | 291,751 / 103,503 |
| largest chunk | 969,542 | 988,341 | 18,799 |
| static CSS | 654,832 | 678,568 | 14,831 |
| chunks | 198 | 222 | 12 of the 24 (20 chunks hold rack code, 10 of them mostly) |

Where the rack bytes are (raw): up front 32,796, of which the 22 rack and 46 equipment kinds of the catalog are 17 KB (about 6 KB gzip: the `Def.parts` builders, not a long list of geometry) and the pure domain (`rack-ops`, `rack-fit`, `rack-sanitize`, `rack-layout`, `rack-leds`, `rack-geometry`, `rack-consumers`, the delete store) 15 KB, needed by the plan store on every load (`withRacks`, `syncMounts`, `deleteRack`). Everything else is on demand: 258,955 bytes in separate chunks (the rig with doors and LEDs, the panel with the elevation and the picker, the inspector sections, the import wizard, the Twin findings, the camera and open-wall hooks). The CSS of the rack panel, elevation, picker, inspector, wizard and delete dialog is imported by those lazy components only. Nothing in `item-mesh`, `dashboard`, `furniture-inspector` or the shell imports a rack presentation file statically (`RackRig`, `RackPanel`, `RackDeleteDialog`, `RackInspector` are `lazy` or `dynamic`); the door notice hook, the Racks tool tile and the palette provider are 1.5 KB.

What was done: `rackEdit`, `rackPatch`, `rackAdd` and `useRackEditable` moved from `use-rack-panel.ts` (live figures, header facts: stats, readout, header code) to `use-rack-edit.ts`, so the inspector and the delete dialog chunks no longer carry the stats and readout code: all static JS -47 KB, 2 chunks fewer (9,926,801 to 9,879,427 on the same sources). Making the catalog kinds lazy was not done: 17 KB is 0.2 % of the static JS and `Def.parts` must exist synchronously for picking, bounds and the golden test (the way the big families do it is the same: eager builders, see the first finding above).

What is left and why: 130 KB of the rack bytes are repeated copies of the same small modules (`rack-readout`, `rack-door`, the role words, the import table) in several chunk groups: Turbopack does not share modules between sibling dynamic imports (the rig, the panel, the inspector and the Twin store are separate roots, and `item-mesh` and the Twin store are themselves loaded from more than one lazy group). `experimental.turbopackChunking` was tried before (see above) and is worse on requests. The cost is disk and the offline worker's cache, not the first visit.

Budgets: raised **only by the racks' share** (first load 2,288,071 to 2,320,867, gzip 732,890 to 743,624; static JS 9,581,297 to 9,873,048, gzip 3,174,747 to 3,278,250; largest chunk 972,011 to 990,810; CSS 656,500 to 671,331; chunks 199 to 211), because the Rack Manager is a new feature with 68 catalog kinds, a 3D rig, a panel, a wizard and the Twin checks, and almost all of it loads on demand. The rest of the overage is not racks': at the time of writing the tree is still over by 23,540 bytes of static JS (7,934 gzip), 7,237 bytes of CSS and 11 chunks, which belong to the other work in the tree (models +40 KB, walkthrough, replay, garden, devices, three +32 KB, Phosphor icon copies) and are for their owners to trim or to justify.

## After the walkthrough, models and racks work

Measured on a production build of `2f24dbe`: first load JS 2,297,323 bytes (gzip 737,774, inside its budget), all static JS 9,887,925 bytes (gzip 3,277,878) in 222 chunks, CSS 673,640 bytes. The growth since the Atelier release is lazy code: the Rack Manager (panel, import wizard, door and light strips: about 290 KB raw in 20 lazy chunks), the model optimiser and finder, the phone-fixed native card sources (not part of the app bundle) and the walkthrough lighting. The first-load and largest-chunk budgets stay as they were; the static totals, the CSS total and the chunk count were regenerated with `--update` (measured plus 3 percent): static JS 10,184,563 (gzip 3,376,215), CSS 693,850, chunks 229.

## After the model curtains and model lights

Production build of the whole tree (`next build`, Turbopack, Apple M1 Max): first load JS 2,309,754 bytes (gzip 742,450; budget 2,320,867 kept), all static JS 10,150,072 (gzip 3,365,111), CSS 680,725, 228 chunks, all inside their budgets. The largest chunk was 992,147 bytes against 990,810 (the app chunk that holds the shared item, catalog and plan editor code, not three.js and not the cloth solver). The cloth solver and its driver are a lazy chunk (`cloth-lazy.tsx`, `next/dynamic`); the model light code (role helpers, glow, the Light section, the pendant cord) is shared app code. Only the largest-chunk budget was raised, by 4,190 bytes to 995,000 (0.4 percent), for the curtain and light share of that chunk; first-load and the other budgets are unchanged.

## After the texture skins and Split parts

Production builds of HEAD and of the tree with this work (same machine, `DOSHY_SOURCEMAPS=1`): first load JS 2,310,281 to 2,312,554 bytes (gzip 743,157 to 743,906: the plan sanitiser `model-skin.utils.ts` that every plan load runs; the skin library, its upload code and the looks table are lazy, `skin-library.module.ts` and `model-skin-looks.utils.ts`), all static JS 10,137,077 to 10,309,687 (gzip 3,364,684 to 3,430,717) in 228 to 233 chunks, CSS 689,263 to 694,988, largest chunk 992,197 to 994,369. The growth is lazy code: the Textures section and its registry, and the Split dialog, preview and engine (the detector, the exporter path), several of whose modules Turbopack repeats across sibling dynamic imports as elsewhere. Budgets raised only by this feature's share: first load gzip 743,624 to 744,400, static JS 10,184,563 to 10,360,000 (gzip 3,376,215 to 3,445,000), CSS 693,850 to 700,000, chunks 229 to 234. First load raw (2,320,867) and the largest chunk (995,000) are unchanged.
