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

## The splash waits for the models

The owner's request: when the home appears, show the real imported models, not grey stand-ins popping in. Code: `src/features/models/application/scene-ready.store.ts` (the gate), `scene-ready.runtime.ts` (jobs, 4 at a time), `src/features/models/domain/scene-ready.utils.ts` (pure: which models, how long), and in the shell `splash-hold.tsx`, `use-scene-hold.ts`, `scene-gate.runtime.ts`, `scene-warm.tsx`, `scene-warm.runtime.ts`.

**Before.** The splash (`boot-splash.tsx`, class `.boot`) was only the `dynamic()` loading fallback of `page.tsx` and `app-root.tsx`: it went away the moment the dashboard's code rendered (0.6 s on a fast local server), long before the plan's models had been fetched, parsed and uploaded. For the next 1 to 40 seconds the scene showed grey stand-in boxes (and a blocky stand-in car) and the models popped in one by one. In `?embed=1` the splash is hidden and the "Waiting for Doshy..." line was shown only until the plan was ready.

**Now.**

- `SplashHold` (mounted last in `dashboard.tsx`) keeps the same `BootSplash` markup over the dashboard until `useSceneHold` says the home looks finished: the plan is loaded (`useActivePlan` status `ready`), the user's own pieces and the car models are read (`useCustom` and `useCarModels` hydrated, so `CATALOG[kind].model` and the car mappings are known), every imported model the pieces in view use is loaded, parsed and warmed, every skin picture they wear is decoded, and the scene has drawn 2 frames with them in place (or 0.7 s passed). Then the splash fades (`--dur-2`, none under reduced motion or on Eco) and is removed.
- What counts (`itemsInView`, `gateKeysOf`, `modelIdOfKind`): the pieces on the storeys that are shown (the level switcher's rule, `levelVisibility`), or only the room's pieces in a room view; their kinds resolved to stored model ids (imported pieces, curtains and lights from models, catalogue cars with a fitted real model), each id once, plus each distinct skin reference. A plan with 10 pieces of 5 different models waits for 5. A stand-in for a model this device lacks (`def.model.missing`) and a car without a real model count for nothing. The 2D plan editor draws no models, so nothing is waited for there. Models used only on storeys that are not shown load when their pieces are drawn, after the splash, as before. The other 16 models of the owner's library are never fetched.
- The gate (`useSceneReady`): `idle`, `waiting`, `ready`; `begin(keys, maxMs)`, `settle(key, loaded | failed)`, `shorten`, `skipIfIdle`. `ready` when every key settled; a failed key (404, unreadable, server out of reach) counts as settled and its piece keeps the stand-in or the "not found on this device" note. One pass per page start: a plan switch later never brings the splash back.

| Safeguard | Value |
|---|---|
| Max wait for the models, models from the server | 12 s from the start of the gate (`FIRST_LOAD_MAX_MS`) |
| ... every model already in this browser's IndexedDB (`IModelStore.has`, a key lookup beside the loads) | 5 s (`CACHED_MAX_MS`), counted from the start |
| ... embedded card (`?embed=1`) | 8 s (`EMBED_MAX_MS`); 5 s when cached |
| The plan (and the piece and car stores) never arrives | 6 s from mount (`START_WAIT_MS`), at once when the sync engine says offline or error: the dashboard shows its own connecting state, as before |
| No canvas to warm on (no WebGL) | models wait 3 s in all for it (`CANVAS_WAIT_MS`), then settle unwarmed |
| Shader compile never answers | 4 s per model |
| After the max wait | the splash goes, the models that are still loading pop in as they always did |

**Prefetch and warm-up.** The gate starts the moment the plan is loaded (the item list is only known then; the models of the plan are fetched in parallel with the rest of the dashboard's first render, not after the pieces mount). `startSceneGate` runs the jobs 4 at a time (`PREFETCH_CAP`): `IModelTemplates.acquire` (IndexedDB or the server, GLB parse, picture shrink to the tier's cap, all off the main thread where the loader already does that). The slot is free as soon as a model is parsed; the warm-up of parsed models runs one at a time: `SceneWarm` (inside the canvas) compiles the model's shaders with `renderer.compileAsync` on a copy that shares the placed pieces' geometry and materials, against the real scene's lights, then uploads each picture with `renderer.initTexture`, yielding to the main thread between pictures. The gate holds each template with `acquire` until the splash has left, so it is parsed once and the placed pieces reuse it (`release` after, the usual 1.5 s grace). Skin pictures go through the shared registry (`acquireSkin`, which now takes an `onFail`), decoded but not uploaded early.

**Embed.** `EmbedDashboard` uses the same hook (after the effects that choose the room and the rack): the "Waiting for Doshy..." line now covers the canvas (opaque `--bg`) until the models of the framed view are drawn, 8 s at most. The Lovelace card's own grey shimmer and poster are unchanged (it shows until the frame's `load` event; what the frame shows after that is this page's own wait). Mobile dashboards (`/m/<id>`) draw no 3D (no three.js there), so they are untouched; guest pages draw the scene through `Scene3D` but have no splash gate (guests keep stand-ins, as before).

**Measured** (production builds of HEAD `2d12643` and of this tree, `next start`, a COPY of the owner's database (171 items, 12 imported pieces + 1 car with a real model = 13 files, 7.9 MB), headless Chrome 150, software GL, 1366x768 cold profile, one run each, page milliseconds, a shared and noisy machine; harness: raw CDP, screenshots at 0.3, 1, 2, 3, 4 s and every second):

| | BEFORE | AFTER |
|---|---|---|
| Eco, splash off | 632 ms (stand-ins from 0.6 s, real models in the 2 s frame) | 2.3 to 2.6 s (4 runs), the first visible frame has the real models |
| Eco, last model file fetched | 1727 ms | 1794 ms (same: prefetch is parallel, cap 4, no serial wait) |
| Eco 390x844, splash off | 626 ms | 2615 ms |
| Balanced, splash off | 630 ms (stand-ins still at 3 s, real at 5 s) | 4730 ms (real models at the first visible frame) |
| Eco, cached models (warm reload), splash off | 306 ms | 1899 ms (parse and warm only, no network) |
| Eco, one model file 404 | 651 ms | 2494 ms (settles on the failure, note "not found on this device" on that piece) |
| Eco, server takes 20 s per model | 635 ms, stand-ins for 40 s | 12.7 s (max wait from the plan load), the rest pops in |
| Eco, fast 3G + CPU 4x | 11.8 s, stand-ins until 52 s | 23.9 s (plan at 11.7 s + 12 s max wait), models still need 50 s on that link, so stand-ins follow |
| Embed `view=room:Office`, wait line gone | never shown, stand-ins at 0.6 s | 1.85 s (real models) |
| Embed `view=rack` / whole house | never shown | 2.3 s / 2.6 s |
| long tasks, Eco (count / total / max) | 8 / 1422 / 373 ms | 7 / 1415 / 414 ms |
| long tasks, Balanced | 14 / 8782 / 3255 ms | 12 / 2761 / 533 ms (the BEFORE run had one 3.3 s task at the start; treat as noise) |
| JS heap at the end, Eco / Balanced | 105 / 195 MB | 106 / 210 MB (the same models are held; Balanced +15 MB is within the garbage collector's spread, not investigated) |
| first contentful paint | 52 to 136 ms | 44 to 148 ms (the server-rendered splash, unchanged) |

The extra wait is the model load itself, not a serial wait on top: models were fetched in the same 1.7 s as before, and the remaining 0.6 to 0.9 s of the splash is parse, shader compile and picture upload of the last models in software GL, work that BEFORE did after the splash as hitches while the stand-ins were still on screen. Real GPUs compile faster; this was not measured on one. Timeline of one Eco run (marks at the gate): gate start 672 ms, first model settled at 1.6 s, last settled at about 2.3 s, gate open, 2 frames drawn, splash gone at 2.4 s. A first version fetched the "which models are cached" answer before starting the loads (780 ms of IndexedDB opening in one run) and held a loading slot while a model warmed; both are now beside the loads, which is why the gate starts within a millisecond of the plan.

Bundle (`node scripts/arch/check-bundle.mjs`, production builds of HEAD and of this tree): first load JS 2,312,415 to 2,312,609 bytes (+194; gzip 742,449 to 742,505; budgets 2,320,867 and 744,400), CSS 690,352 to 690,636, static JS 10,440,597 to 10,409,885, 237 to 236 chunks. The static JS, its gzip and the chunk count were already over their budgets at HEAD (other work in the tree); this change does not move them up. Budgets unchanged. The gate store and the pure helpers are small and sit in the dashboard chunk with the plan stores.

Not verified: a real Raspberry Pi, a real GPU (software GL only: compile and upload times there are a ceiling, not a measurement), the Home Assistant ingress path, a real Lovelace card (only the page the card frames), the Light, Detailed and Ultra tiers (the gate does not look at the tier), reduced motion in a browser (the fade uses the duration tokens, which are 0 there), a plan with a skin or several storeys in a browser (covered by unit tests only; the owner's copy has no skins), and a plan that starts in the 2D editor.

## After the backup, model parts, rack embed and splash gate work

Measured on a production build of `fcf566b`: first load JS 2,312,609 bytes (gzip 742,506) and the largest chunk 994,449 bytes, both inside their budgets and unchanged in kind; all static JS 10,409,855 bytes (gzip 3,456,455) in 236 chunks, CSS 690,636 bytes. The growth over the previous release is lazy code: Backup and move (dialog and routes), Split parts and Textures, the rack embed view and its optional panel, and the loading gate (about 200 bytes in the first load). The budgets for static JS (10,500,000, gzip 3,490,000) and the chunk count (240) were raised by about 1 percent; first load and the largest chunk stay as they were.

Multi-source model finder (production builds of HEAD `824776c` and of this tree, same machine, `scripts/arch/check-bundle.mjs`): first load JS 2,312,609 to 2,314,883 bytes (+2,274; gzip 742,506 to 743,257; the library facts table `model-source-info.utils.ts` and the piece source sanitiser `cleanSource` that every plan load runs), all static JS 10,409,855 to 10,493,754 (gzip 3,456,454 to 3,486,385; +83,899), CSS 690,636 to 691,895, 236 to 237 chunks, largest chunk 994,449 unchanged. The finder dialog, its key panel and link form stay in the lazy chunk behind `sketchfab-lazy.tsx`; the sources, the guarded fetch and the use case are server code and add nothing to the browser. Every budget still holds and none was raised.

From my computer and drag and drop (production builds of HEAD `4ef718c` and of this tree, same machine, `scripts/arch/check-bundle.mjs`): first load JS 2,314,883 to 2,316,933 bytes (+2,050; gzip 743,256 to 744,008; the listener and overlay of `model-drop-host.tsx`, the file facts of the finder's source table and the store the drawer reads), all static JS 10,494,082 to 10,497,158 (+3,076; gzip 3,486,489 to 3,486,226), CSS 691,895 to 692,466, 237 chunks both; the largest chunk is unchanged. No budget was raised. The panel (`model-finder-file.tsx`), the zip packer and the file planning load with the finder, never at first load; the drop opens the existing catalog drawer chunk instead of a second dialog chunk (a first version with its own dialog duplicated the import form in a separate chunk: +80 KB of static JS and over budget, so it was removed).

Draco and meshopt decoding, the uv aware simplifier and the loader (production builds of HEAD `d9d1742` and of this tree, same machine): first load JS 2,316,933 to 2,317,263 bytes (+330; gzip 744,008 to 744,105), all static JS 10,497,158 to 10,536,730 (+39,572; gzip 3,486,226 to 3,498,704, +12,478), CSS and the largest chunk unchanged, 237 to 239 chunks. The growth is all lazy code behind the finder and the import: three's `DRACOLoader` (about 15 KB), its worker source, three's meshopt decoder module (29 KB, the WebAssembly is inline in it) and the loader and compression utilities; none of it is in the first load. **The static JS budget was raised on purpose from 10,500,000 to 10,540,000 bytes and its gzip budget from 3,490,000 to 3,500,000** (measured plus about 0.04 percent), because the decoders are the price of importing the most common kind of downloaded model (IKEA, glTF-Transform and gltf-pipeline output, half of NASA's files). The two Draco WebAssembly files (`public/draco/`, 195 KB wasm and 59 KB wrapper) are plain assets, not JS chunks, and count in neither budget; the first load, gzip first load, largest chunk, CSS and chunk count budgets were not touched. `next build` also emits three's own default copies of the Draco files under `.next/static/media` (three's `DRACOLoader` names them with `new URL(..., import.meta.url)`; the app points the loader at `public/draco/` instead, so those copies are never requested): about 1.3 MB in the build output and in the Docker image, not in any budget.

## Bundle budget raised for the model optimisation work (0.11.0)

Measured on production builds of the same tree with and without the model optimisation work (batching, level of detail, glass handling, the truthful budget meter, Fit to budget and Optimise my home, hidden interior removal, quantisation, the tuned simplifier): first load JS 2,317,263 to 2,346,334 bytes (+29,071, gzip +5,385), all static JS 10,536,730 to 10,681,224 (+144,494, gzip +51,120), the largest chunk 994,449 to 1,019,285 (+24,836), CSS 692,466 to 693,962, 239 to 248 chunks. The budgets in `scripts/arch/bundle-budget.json` are raised to those numbers plus a small margin and no more. Most of the static growth is lazy by design (the Fit to budget dialog and its service, the interior removal and quantisation code in the optimiser chunk, loaded when a model is imported or the dialog opens). The first load share is the scene's own code (level of detail driver, batch scope, glass settling, the meter store) and the largest chunk growth is in the chunk that holds the scene; which module of it grew was not attributed with the bundle report, so splitting the batching code into a lazy chunk (it is off by default) is the first thing to try when the budget is needed again.

## Bundle budget raised for the PBR materials work (0.12.0)

Measured on production builds (clean `next build`, same machine, `scripts/arch/check-bundle.mjs`) of git HEAD `d9ac661` and of a copy of it carrying only the PBR materials work (finishes, tier knob, specular gain, shell coat, the owner's Surface sliders, the model metal rule): first load JS 2,346,392 to 2,349,082 bytes (+2,690, gzip 749,514 to 750,347), all static JS 10,682,476 to 10,695,840 (+13,364, gzip 3,550,353 to 3,555,720), the largest chunk 1,019,285 to 1,020,940 (+1,655), CSS 693,962 to 694,641, chunk count 248 unchanged. The first load growth is the sanitiser every plan load runs (`Item.surface`: `model-surface.utils.ts`, the guest strip and split rules) and the model template rule (`model-metal.utils.ts`); the rest is lazy (the finishes and `resolveLook`, the specular gain, the Surface sliders and their stylesheet, the room floor coat). One trap found on the way: importing three's `ShaderChunk` (the whole table of shader strings, about 359 KB) from a module a first-load file imports pulled it into the first load (2,705,438 bytes); the patch of the chunk lives in `spec-env-install.utils.ts`, imported only by the scene's material builders, and `spec-env.utils.ts` (what first-load files may import) has types only. Budgets: first load 2,346,400 to 2,349,100 (gzip 749,500 to 750,400), static 10,683,000 to 10,696,400 (gzip 3,550,000 to 3,555,800), largest chunk 1,019,300 to 1,021,000. HEAD itself was 14 bytes over the first-load gzip budget and 353 bytes over the static gzip budget on the same machine; the new gzip budgets include that.

## After PBR finishes, volumetric light and the exploded view

Measured on a production build of `361285f`: first load JS 2,350,663 bytes (gzip 751,171; +1,563 over the previous budget, which is the finish library, the volumetric knob and the exploded store), all static JS 10,780,670 bytes (gzip 3,589,039; +84 KB, +3 chunks) and the largest chunk 791,300 bytes (down from 1,019,285, since the chunks were re-split). The growth is lazy code: sun shafts and lamp volumes load on demand, the exploded view and its bar are lazy, and the Surface sliders sit in the inspector chunk. Budgets were raised to the measured numbers plus about 0.5 percent: first load 2,352,000 (gzip 752,000), static JS 10,800,000 (gzip 3,600,000), chunks 253; the largest-chunk and CSS budgets are unchanged.

## 0.12.1 audit: time to a drawn home, phones, ingress

Method: production builds in `/tmp` git worktrees (HEAD as BEFORE, HEAD plus this work as AFTER; AFTER rebuilt from a clean `.next`), `next start`, a COPY of the owner's database (190 items, 32 imported models, 57 MB of blobs), no Home Assistant, private headless Chrome with `--use-angle=metal` at 1366x768, `scripts/perf/load-bench.mjs --gl metal --tier <t>`: a cold visit (empty profile) and a warm reload (HTTP cache, service worker, IndexedDB). BEFORE and AFTER servers alternate run by run, medians of 3, the spread is in brackets. The machine was shared (load 5 to 35), so wall times vary a lot; counts and bytes are exact. New numbers: **splash off** = the loading splash gone with a canvas on screen, **gate open** = every model warmed (the `performance.mark('gate:*')` marks of `scene-ready.store.ts`).

### Where the time went (BEFORE, Balanced, owner plan)

| Measure | Cold | Warm |
|---|---|---|
| JS on the wire / decoded | 1.84 MB / 5.5 MB | 0 (cache) / 5.5 MB |
| requests (API / model files) | 254 (50 / 33) | 222 (18 / 1) |
| model bytes on the wire (gzip by Next) | 11.5 MB | 0 |
| first model file asked / last done | 1.7 s / 2.1 s (fresh IndexedDB, busy main thread) | 0 |
| gate open | 8.6 s [6.1 / 12.0] | 6.5 s, **by the 5 s cap, about half the models warmed** |
| splash off | 9.0 s | 7.0 s |

Findings: (1) the network is not the cost, parse, shader compile and texture upload are. A warm reload compiled 153 new shader programs for its first 17 models (41 for the first alone, about 9 per model), `getProgramInfoLog` alone was 1.2 s of the main thread in a CPU profile; (2) the scene kept drawing frames behind the splash (each model arrival re-renders the stand-ins, up to 10 frames of 30 ms JS), starving the warm-up queue; at Balanced and up the cached gate hit `CACHED_MAX_MS` with half the models still cold, so they popped in after the splash.

### Changes and results

| Change | Result | Decision |
|---|---|---|
| Canvas paused (`frameloop never`) while the gate is `waiting` (`scene-3d.tsx`) | Balanced warm: gate open 6.5 s to 2.9 s, splash 7.0 s to 4.6 s; cold 9.0 s to 6.4 s | adopted |
| Gate finale: one `compileAsync` of the whole scene once the last model is warmed (`SCENE_KEY`, `scene-warm.tsx`) | on top of the above: Balanced warm 4.6 s to 3.1 s, cold 6.4 s to 5.5 s | adopted |
| `/m/<id>` and guest pages: root layout loads the wall display and screensaver lazily; `model-templates.service.ts` loads the glass and metal rules (they import three) with the parser | `/m/2` JS wire 955 KB to 760 KB (-20 %), decoded 3.0 MB to 2.4 MB, scripts 35 to 28, requests 69 to 55; first load JS of `/` per Next 2,351,054 to 2,065,920 with the shared registry (1,664,264 before it, see Bundle) | adopted |
| Plan tool bars in one lazy chunk, Energy, Inbox, Media panels and shortcuts overlay lazy, `scene-env.tsx` (drei Environment, HDR and EXR loaders) lazy so Eco never loads it | Eco cold: scripts 50 to 48, JS wire 1.63 MB to 1.56 MB (-4.6 %), requests 245 to 235, CSS wire -13 KB | adopted |
| `Cache-Control: no-transform` on model files (no gzip by Next) | server time for 33 models in 4 parallel requests 1152 ms to 147 ms (localhost), but wire bytes +41 % (11.5 MB to 16.2 MB) and the browser's time to the last model unchanged within noise (3.3 s vs 2.9 s) | **dropped**: wins only above about 27 Mbit/s, loses on slow links, ingress already forces identity |
| SQLite `mmap_size` for blob reads | 52 MB of models read in 34 to 48 ms instead of 61 to 111 ms | dropped: 0.5 ms per MB is not the cost, and mmap adds a SIGBUS risk |

Per tier, medians of 3, splash off (gate open), seconds; one Detailed dev cold run (12.2 s) was disturbed by my own server start and is inside the spread:

| Tier | Cold BEFORE | Cold AFTER | Warm BEFORE | Warm AFTER |
|---|---|---|---|---|
| Eco | 2.9 (2.6) | 2.7 (2.3) | 2.3 (2.0) | 2.1 (1.6) |
| Light | 4.8 (4.5) | 4.2 (3.1) | 4.2 (3.9) | 2.9 (2.1) |
| Balanced | 9.0 (8.6) | 5.5 (3.7) | 7.0 (6.5) | 3.1 (2.0) |
| Detailed | 10.4 (9.9) | 4.8 (3.3) | 6.3 (5.7, timeout 3 of 3) | 4.9 (3.2) |
| Ultra | 11.1 (10.6) | 4.3 (2.9) | 6.2 (5.7, timeout 3 of 3) | 4.3 (2.8) |

Total blocking time during the load fell 15 to 55 percent, main thread script time 30 to 50 percent. Screenshots of Eco, Light, Detailed and Ultra before and after were looked at and pixel diffed (`scripts/perf/pixel-diff.mjs`): the differences are the falling snow and confetti, twinkling fairy lights and AO noise, the same size as two BEFORE runs against each other (Detailed 4.9 % vs 4.1 %). After the splash the first frame still costs about 650 ms (the shadow and post stack programs that `compileAsync` does not cover).

### Slow link, offline, ingress

- Fast 3G / Slow 4G preset (4x CPU, 1.6 Mbit, 150 ms, `--throttle`, Eco, 800x480): canvas ready 12.3 s to 11.7 s, splash off 24.4 s to 24.0 s (within the spread). The wire is the limit: 1.55 MB of JS takes 8 s, the critical chain is HTML scripts (0 to 3.9 s), then plan and settings (4.5 s), then the dashboard's 24 lazy scripts (4.8 to 10.8 s), then `/api/db/resources?kind=piece&inline=1` (235 KB raw, asked at 10.9 s because the store is created when the scene code runs), then the model files (14.7 s), then the 12 s gate cap. Starting the piece list in parallel with the scripts would remove about 3 s of that chain; not done (it needs a boot-time fetch that `request()` consumes).
- Offline: `load-bench --offline` on AFTER: cold, warm (102 of 234 requests answered by the worker), offline reload boots in 312 ms, the 17 failures are `/api/*`.
- Ingress: the real front server and simulator (`scripts/ingress-server.mjs`, `scripts/ingress-simulator.mjs` on a `next start`) serve the page and boot it: 60 requests, 48 API calls, no failures. The front server forces `accept-encoding: identity` towards Doshy, so through ingress the 3.4 MB of JS travels uncompressed on the add-on leg; whether Home Assistant compresses on its own edge was not verifiable here. One pre-existing leak: `/landing/poster-dark.webp` is a CSS `url()` without the ingress prefix (404 in the simulator, 6 times per load). Request count is what matters on that path (each request crosses Home Assistant's auth and the Supervisor).
- SQLite and the server: `PRAGMA quick_check(1)` at open takes 0.27 s on 60 MB (startup only), the plan is 32 KB (8 KB gzip), `/api/db/settings` 7.7 KB, blob reads cost about 1 ms per MB on the event loop. Nothing to fix.

### Bundle (clean `next build`, `check-bundle.mjs`)

| | BEFORE | Lazy loading only | AFTER (with the shared registry) |
|---|---|---|---|
| first load JS of `/` (raw / gzip) | 2,351,054 / 751,998 | 1,664,264 / 524,930 | 2,065,920 / 641,985 |
| all static JS (raw / gzip) | 10,790,714 / 3,598,435 | 13,089,999 / 4,394,691 | 10,923,249 / 3,733,618 |
| largest chunk | 791,343 | 791,300 | 778,098 |
| chunks | 251 | 309 | 270 |
| repeated source bytes (`bundle-report`) | 3.2 MB | 5.5 MB | not re-measured |

**Why the static total grew by 2.3 MB with the first lazy changes.** Turbopack gives a lazy chunk group only the modules its parent group does not already hold, and a module needed by several sibling lazy groups is copied into each. The root layout used to import the wall display, which imports the sky chart, advisor, plan store and the Sheet and HUD panel shells, so those sat in the first scripts and every lazy panel found them there. Taking the wall display out of the layout (the real gain for phones and guests) took them out of the common parent: `sheet.tsx`, `hud-panel.tsx`, `error-state.tsx`, `view-inset` and the most used Phosphor icons were then repeated in 36 to 48 chunks each (Phosphor alone 0.9 to 1.5 MB). `experimental.turbopackChunking` (`requestCost 60000`, `priorityRoutes`) was tried on the same tree and changed nothing (13.14 to 13.09 MB).

**The fix**: `src/app/_shell/shared-modules.registry.ts` (imported by `theme-class.tsx`, a client component of the root layout) names the 157 small, pure modules and 109 icons that were repeated in 4 or more chunks, so they travel once with the first scripts again. The list was made from `bundle-report.mjs --dups` and filtered by import graph: a module that reaches three.js, the plan store, the catalog or the container, or more than 12 files, stays out (a first unfiltered list pulled 1 MB of those into the first load). Result: static JS 13.09 to 10.92 MB (-17 %), chunks 309 to 270, first load 1.66 to 2.07 MB (still 12 % under BEFORE). The cost is a little more at first visit, because some hoisted modules are needed by panels the first visit does not open: Eco cold JS on the wire 1.56 MB (lazy only) to 1.61 MB (BEFORE 1.63 MB), 48 to 54 scripts, `/m/2` 760 KB to 834 KB (BEFORE 955 KB), 28 to 30 scripts. Chunks stay 10 above the 260 aimed at and static JS 20 KB above 10.9 MB: the rest is the inherent repetition of Turbopack's sibling groups (rack, device, model code and Phosphor icons used by one or two panels each).

**Budgets** (`scripts/arch/bundle-budget.json`, measured plus 0.5 %, all seven): first load 2,352,000 to 2,076,300 (gzip 752,000 to 645,300), static JS 10,800,000 to 10,978,000 (gzip 3,600,000 to 3,752,400), largest chunk 1,021,000 to 782,000, CSS 700,000 to 699,900 (HEAD measured 701,624, over its budget; the build of this tree is 696,375), chunks 253 to 272. The static JS and chunk budgets are a little above BEFORE on purpose: the lazy groups this work added (tool bars, panels, scene environment) cost 20 to 40 chunks of repeated code for a first load that is 12 percent smaller and a phone page that loads 13 percent fewer bytes. `test/app/_shell/static-imports.test.ts` keeps the root layout, the phone dashboard and the guest shell free of three.js (and the layout free of the plan store); when the budget check grows again, regenerate the list with `node scripts/perf/bundle-report.mjs --dir <worktree> --dups 40 --json-dups out.json` on a `DOSHY_SOURCEMAPS=1` build.

### Not done, and why

- Catalog by category (655 KB raw, 28 % of the first scripts): `CATALOG[kind]` is read synchronously everywhere and the plan store imports it, so `/m` still loads it; needs the design in "Not done (plan)" above and the lead's approval.
- Early fetch of the settings, plan and piece list from the HTML (about 3 s on Slow 4G, 0.1 to 0.3 s on a LAN).
- The splash gate can open before the custom pieces have reached a new device (`useCustom` is hydrated from an empty localStorage, the server copy arrives later): on the Slow 4G runs the gate began 0 to 0.1 s before the piece list in 4 of 6 runs. Fix idea: expose the sync engine's per document `synced` flag and wait for it. Pre-existing, not touched.
- Parsed template cache in IndexedDB, KTX2, brotli, font preload changes, `/landing` leak under ingress.
- Not verified: a real Raspberry Pi, a phone, real 3G/4G, a real Home Assistant ingress (compression at its edge), HTTP/2, the wall display with the lazy chunk on a device that was offline at start (the screensaver chunk is fetched at start when it is enabled), Light and Eco gate behaviour with a plan that has no models.

