# Runtime performance (the browser side)

Audit of the 3D scene and the React runtime, the benchmark that measures them, what was fixed with before and after numbers, and the plan for the rest. Server and load time are in [performance-server.md](performance-server.md) and [performance-load.md](performance-load.md); the earlier work (lazy container, module counts) in [performance.md](performance.md).

## Method

- **Fixture**: a copy of the maintainer's database (plan "Home": 117 items, 10 walls, 9 openings, 14 rooms, 1 level), a production build (`next build --no-mangling`, so component names survive; React is the production build), headless Chrome 150 with **software WebGL (SwiftShader)**, viewport 800x500 (the compact "tiny" layout, a Pi wall display), clock frozen to 2026-06-21 14:00 (no holiday decoration, summer foliage), a fake Home Assistant inside the tab (1147 entities, 6 sensors change on every 3 s poll, half of them sensors the plan links).
- **What is trusted**: counts that do not depend on the machine's load (the machine ran at load average 40 to 60): React commits and which components rendered, WebGL draw calls and triangles per frame (counted at the GL call, per render target), objects, geometries, programs, listeners, DOM nodes, heap after GC. The "frame callback" milliseconds (JS time inside animation frame callbacks, i.e. three.js and the post stack submitting a frame) is relative only: repeat runs differed by about 5 percent. **Absolute fps is meaningless** (software GL); on a real GPU the same JS cost is what limits a 60 fps frame.
- **Not verified**: a real GPU, a Raspberry Pi, a phone, a real Home Assistant under load, the 1280x720 desktop layout, a CPU throttle, the night and holiday dates (the benchmark supports all of them, see "Running it"; they were not run).

## Benchmark

`scripts/perf/runtime-bench.mjs` (Chrome DevTools Protocol, no dependencies, Node 22+). Pieces: `runtime-cdp.mjs` (client, Chrome launcher), `runtime-page-hooks.mjs` (what is counted inside the page), `runtime-measure.mjs` (windows, deltas, CPU profile), `runtime-ui.mjs` (real mouse input), `runtime-fixture-ha.mjs` (the fake Home Assistant), `runtime-scenarios.mjs`. Pure parts are tested by `scripts/perf-runtime.test.mjs` (part of `npm test`).

```bash
# against a production build you started yourself (use a COPY of your data: HOUSEY_DB_PATH)
node scripts/perf/runtime-bench.mjs --url http://127.0.0.1:3250 --chrome "<path to Chrome>" --port 9444 --out /tmp/run.json
node scripts/perf/runtime-bench.mjs --url http://127.0.0.1:3250 --cdp http://127.0.0.1:9391 --scenarios idle,orbit --tiers eco,medium --attribute --profile
node scripts/perf/runtime-bench.mjs ... --viewport 1280x720 --now 2026-12-24T18:00:00 --cpu 6 --churn 20
```

The options are listed at the top of the script. Per scenario it reports React commits (per renderer, with `--attribute` per component and "triggers": components that rendered although their parent did not, which is where a cascade starts), drawn frames, draw calls and triangles per frame and per render target (shadow map, post stack), JS time in frame callbacks, main-thread busy percent, layouts, style recalculations, long tasks, heap after GC, DOM nodes, event listeners, API requests, and (`--profile`) the CPU self-time top 15. The scene census (`scene`: objects, meshes, instanced meshes, unique geometries and materials, programs, `frameCallbacks` = useFrame callbacks, `pointerTargets` = objects raycast on every pointer move, labels) comes from `window.__scene`.

Scenarios: `idle` (per tier), `hover`, `orbit`, `tier` (every tier twice: leak check), `levels` (x10), `panels` (x10), `plans` (x5, needs two plans), `walk`, `replay`, `layers` (each overlay layer on and off). Edits made in the page (an added level) never reach the database: the benchmark answers every write to `/api/db/*` itself. The service worker is bypassed.

`window.__scene` (renderer, scene, camera, stores) existed in development builds only; a production build now has it when `localStorage['doshy.probe'] = '1'` (the benchmark sets it; `src/features/scene3d/presentation/dev-probe.utils.ts`). Nobody else gets it and nothing is copied per frame.

Saved results: `docs/perf-baselines/runtime-before.json` (HEAD 1fce2c0 plus the probe) and `runtime-after.json` (with the fixes below), same fixture and commands.

## Findings, ranked by impact

1. **Half of every film-tier frame was the sun's shadow map, redrawn on every frame.** Draw calls per frame at Balanced: main pass 1978, sun shadow pass 1999 (1893 shadow casters), post stack 300. Freezing the shadow map in a test took the frame from 4233 to 2234 draw calls and the JS time per frame from 21.6 to 16.7 ms. Eco and Light already redrew it only when something that casts a shadow moved; Balanced, Detailed and Ultra "as always".
2. **The frame is the renderer, not the app's code.** At Balanced the post-stack callback (it renders everything) is 22.9 ms of the 23.5 ms per frame spent in all 457 `useFrame` callbacks; the other 456 together cost 0.66 ms (3 percent). The per-item, per-wall, per-opening callbacks the static audit worried about (`useItemFrame` x117, wall glow x128, the Live layers) are not where the time goes. What costs is the number of draw calls: 2164 meshes at Detailed (1405 of them in the 117 items; 12 per item, already baked per material), 1573 unique geometries, 735 materials, 2780 objects walked by `projectObject` and `updateMatrixWorld` on every frame.
3. **Balanced and above never sleep in the garden** (summer, any weather): `FoliageDriver` calls `keepAlive()` on every frame, so the scene draws at the screen's rate for ever: 31 fps with 26 ms of frame JS in this software-GL run, main thread 88 percent busy, 24 hours a day. Eco and Light idle at 0.5 fps (heartbeat) without Home Assistant changes.
4. **A Home Assistant change that reaches the scene wakes it for 300 ms** (the settle burst redraws everything, shadows included), and linked sensors ease their glow for about a second: with 6 changes per poll Eco draws 12 fps instead of 0.5. Fan-out per poll before the fixes: 10 commits and 56 `RoomFloor` renders (14 rooms x 4 polls) plus their label roots.
5. **Opening any panel re-rendered the whole scene.** `Dashboard` re-rendered (it owns the panel state) and re-created `<Scene3D />`, which has no props but was not memoised, so every React Three Fiber component under it rendered: 3120 `GroupMesh`, 1800 `Bar`, 1260 `Overlay` renders in 10 open/close rounds (about 300 per toggle), 19.7 commits a second, 2 long tasks.
6. **Live layers cost nothing to draw but everything to mount**: with the layer "Off" (the default) `LiveLayers` kept about 10 frame callbacks and 8 scene objects per room mounted and fading to zero. They are small per frame (finding 2) but 3 meshes per room are transparent planes the renderer still sorts, and every poll re-rendered them (168 `Overlay` renders in 12 s of idle).
7. **132 objects were raycast on every pointer move** (every item, even a rug with no entity). Measured cost on Eco: `intersect` is 1 percent of the main thread while hovering. Small.
8. **Orbiting commits 28 times a second** (`CompassHud` and its ring re-render on every camera step, `MonoLabel` twice each). In the CPU profile React is not in the top 15 functions (three.js is); small.
9. **1 level switch re-renders every item** (117 `ItemMesh`/`ItemInner`/`ItemParts`, 153 renders a second during the 10 switches): the level context carries `active`, so every consumer renders. About 20 to 40 ms on a desktop per switch (not a long task here).

Checked and fine (do not re-check): HA polling (3 s, one request, single flight, hidden tabs pause, ETag 304, `mergeStates` keeps identities); tier changes rebuild the canvas without leaks (2 rounds over all five tiers: heap 57.6 to 58.6 MB, geometries 767 and programs 29 before and after); plan switch x5 and walkthrough enter and leave leave the scene object and geometry counts unchanged (1527/778 and 2344/2344); panels x10 return DOM nodes and listeners (998 and 6284 to 6297); the frame pacer, `keepAlive` discipline of the opening and level easings; picking in the editing views (analytic, no raycast).

## Fixed (before and after, same fixture and commands)

Idle, per tier (draw calls per frame, JS in frame callbacks per frame, React commits per second):

| tier | draw calls | frame JS ms | commits/s |
|---|---|---|---|
| Eco | 1396 to 1416 | 9.0 to 7.6 | 3.75 to 2.25 |
| Light | 1562 to 1536 | 10.2 to 10.7 | 3.42 to 2.17 |
| Balanced | **4790 to 3226 (-33 %)** | 26.4 to 21.7 (-18 %) | 3.91 to 2.33 |
| Detailed | **5361 to 4193 (-22 %)** | 32.5 to 28.3 (-13 %) | 4.41 to 2.08 |
| Ultra | 5386 to 5052 (-6 %) | 33.5 to 32.2 | 3.66 to 2.17 |

The sun shadow pass at Balanced went from 1999 to 426 draw calls per frame (-79 %); on a run without Home Assistant changes the whole frame went from 4233 to 2581 calls and 23.8 to 18.3 ms (-23 %). Triangles per frame at Detailed: 1.11 M to 0.94 M. Screenshots before and after at Balanced are identical to the eye.

Scenarios at Balanced:

| scenario | before | after |
|---|---|---|
| panels x10, commits per second | 19.7, 2 long tasks (116 ms), `Provider` cascade 30 | 8.8, 0 long tasks, no cascade |
| panels x10, `RoomFloor` renders | 98 | 30 |
| orbit, long tasks | 3 (489 ms) | 0 |
| level switches x10, draw calls per frame | 4792 | 3268 |
| level switches x10, `RoomFloor` renders | 42 | 14 |
| walkthrough enter and 4 s, long tasks | 3 (1557 ms) | 2 (159 ms) |
| plan switch, long task each | 131 to 281 ms | 119 to 129 ms |
| any layer on, draw calls per frame | about 4790 | about 3300 |
| event listeners after load | 6577 | 6263 (-313) |

What changed:

- `src/core/lib/frame-pacer.utils.ts`, `src/features/scene3d/presentation/frame-driver.tsx`, `src/app/_shell/scene-3d.tsx`: **every tier is paced** (the plain always-drawing loop is gone) and **every tier redraws the sun's shadow map only when something that casts a shadow may have moved**, through the sun's own `shadow.autoUpdate` (the lamps keep their own schedule). A still scene draws no shadow pass; moving casters redraw it at most every 100 ms (Balanced), 50 ms (Detailed), 33 ms (Ultra) while nobody touches the view, and every 33 ms (Balanced) or every frame (Detailed, Ultra) while the owner touches it. Eco and Light behave as before. Behaviour change to know about: a swaying plant's shadow updates at 10 to 30 a second instead of 60 (the plant itself still moves every frame). Tests in `test/core/lib/frame-pacer.utils.test.ts`.
- `src/app/_shell/scene-3d.tsx`: `Scene3D` and the scene contents are memoised, the frame policy is computed once per tier: the HUD no longer drags the scene along.
- `src/features/scene3d/presentation/room-floor.tsx`, `src/features/live/application/live.store.ts` (`useLiveRoom`): a room subscribes to its own lights, its own temperature entity and its own figures, not the whole state map.
- `src/features/live/presentation/live-layers.tsx`: the rooms' layer meshes are mounted only while a layer is up or still fading out.
- `src/app/_shell/item-mesh.tsx`: only an item with an entity, a curtain card or a desk carries pointer handlers.
- `src/core/hooks/use-reduced-motion.ts` with `src/core/utils/shared-media-query.utils.ts` (test: `test/core/utils/shared-media-query.utils.test.ts`): one media query list and one listener for the whole page instead of one per component (313 listeners fewer).

Final pacer table (Balanced 33 ms under the owner's hand), rebuilt and re-run for hover, orbit and panels: hover 4790 to 3819 draw calls per frame (-20 %), frame JS 25.4 to 22.4 ms; orbit 4789 to 3873 (-19 %), 27.8 to 23.5 ms, 0 long tasks (was 3); panels 8.8 commits a second, 0 long tasks. The tables above and the saved `runtime-after.json` come from the earlier run where Balanced drew a shadow on every frame under touch.

## Plan for the rest (impact, effort)

1. **Ambient frame cap for Balanced and up** (decision for the owner, effort S): while only ambient motion (plants, clouds) runs, draw at 30 fps like Eco (10) and Light (20) do: halves idle CPU and GPU in the garden, 24 hours a day. Not done: it changes how swaying plants look at 60 Hz screens. `AMBIENT_MS` in `frame-pacer.utils.ts` has the knob (today it applies only when `capMs > 0`).
2. **Merge static item meshes** (effort L, risk: picking, selection, glow parts, cut-away): 1405 meshes in 117 items cost a draw call each in the main pass; baking per material across items, or instancing repeated pieces, is the only big lever left on the frame (the renderer is 97 percent of frame JS). Measure with the benchmark's draw call counters.
3. **Fewer post-stack passes at Balanced and up** (effort M): 296 draw calls and 6 render targets per frame outside the scene pass; check which are visible at Balanced.
4. **Level context** (effort M): split `active` from `id` and `elevation` in `LevelCtx` so a level switch renders the two levels' items that change, not all 117.
5. **Poll fan-out** (effort M, each small): `live.store` `update()` rescans all states per room per changed poll; `useWatts` copies a 3600-sample array per tracked plug per poll; `MaintenanceDriver` rebuilds the board and writes `localStorage` per poll (also during replay); `useOccupancy` runs once per caller; anomaly `raw` gets a new identity on every run (chip and alert re-render); `RoomRail`, `OpenChip`, `LaundryChip`, `MediaPanel`, `Pipes`, `CarEvRing`, `LeaksScene` subscribe to the whole map; `useSky` has 22 callers with their own 30 s timers; `useLiveHistory` re-renders the live bar every poll. Use `selectStates` (exists) or per-entity selectors, and structural equality before `set`.
6. **Per-label React roots** (effort M): `declutter-marker.tsx` makes one `createRoot` per label and re-renders it after every owner render; `createPortal` into one tree removes the roots and 40 label commits per 12 s of idle.
7. **Small**: `CompassHud` imperative ring (28 commits a second while orbiting); `OpenAir` and `OpenGlow` mounted only while a window is open (2 `Stream` shader materials per linked window); `useItemFrame` early-out for settled items; `SceneHtml` writes style only on change; `Color.set(string)` per frame in `flows.tsx`/`energy-flow.tsx`; `matchMedia` per walk frame; `cloud-shadows.tsx` calls `keepAlive()` at night with the group hidden (no gain while the foliage keeps the loop awake); the overlay layer host is not gated by view; twin registry fetch at startup in every view.
8. **Startup**: the first frames at any tier spend about 8 s of JS compiling shaders in software GL, and procedural texture slicers (`vnoise`) run for the first 10 s; see [performance-load.md](performance-load.md).

## Imported models (Sketchfab)

A downloaded model is not cheaper than a procedural piece in triangles or texture memory (1k to 5k triangles and 16 to 50 MB of pictures each against about 130 triangles and no pictures), but a single-material model needs 2 to 6 draw calls per copy where the procedural sofa needs 22, and an unmerged one (32 primitives) 96. The import optimiser merges per material, shrinks pictures and keeps a far level of detail that Eco and Light draw; the plan's model budget per tier and the numbers are in [models.md](models.md). Instancing across copies was measured and not built (1.4 ms of JS at 30 merged copies).

## Rack Manager

Idle scenario, 800x500, software GL, two alternating runs each, the owner's plan with and without 3 racks holding 35 devices (details in [rack-manager.md](rack-manager.md)):

| tier | draw calls | triangles | frame JS ms | commits/s |
|---|---|---|---|---|
| Eco, without / with | 1,353 / 1,363 | 133,200 / 132,100 | 6.4 / 6.6 | 2.0 / 1.4 |
| Balanced, without / with | 3,069 / 3,298 (+7 %) | 463,200 / 479,500 (+3.5 %) | 15.1 / 16.2 | 2.25 / 1.95 |

## Cloth physics of model curtains

Curtains made from an imported model (docs/curtains.md, "Real model curtains") run a small position based solver on the processor: `knobs().cloth` gives the tier's grid, steps and how many curtains may be awake at once (Eco and Light 0, Balanced 2 at 13 by 24 with 2 substeps at 30 steps a second, Detailed 4, Ultra 8). A curtain simulates only while shown, on screen, within 12 m of the view and at least 80 px tall, and sleeps after a second of stillness (no steps, no frames asked for). The solver lives in a lazy chunk (`cloth-lazy.tsx`), typed arrays only, nothing allocated per frame; the position and normal buffers of each placed copy are private, so the template and other copies are untouched; the vertex binding is computed when the curtain first shows and not stored.

Measured (the owner's build in a /tmp worktree, `next start`, Chrome 150 headless on an Apple M1 Max through ANGLE Metal, 1366x768, Balanced, a small synthetic room with four 6k vertex curtains, a window open and a fan on, JS time in animation frame callbacks and GL calls from `runtime-page-hooks.mjs`): 2.16 ms of JS per frame and 244 draw calls per frame with the cloth awake against 2.19 ms and 244 with reduced motion asked for (no measurable difference: the solver step of one 13 by 24 grid was 0.45 ms for 30 Hz in a Node micro measurement, about 0.2 ms a frame per awake curtain, and the vertex write of 6k vertices is of the same order). No draw call is added. Heap was 100 MB static and 115 MB while swaying after 20 s; the two minute heap run, a Raspberry Pi and a computer without a GPU were not measured.

## Model lights against catalog lamps

20 lamps in the same small starter room (20 `floor_lamp` against 20 copies of one imported floor lamp with a glowing shade, all linked to lit fake Home Assistant lights, the starter plan's own lights removed), production build, Chrome 150 headless on an Apple M1 Max through ANGLE Metal, 1366x768, 6 s window per tier. Draw calls and JS are totals per second over every `renderer.render` call (scene, shadow and post passes; the frame rate was not pinned), so compare the two columns of one row, not the rows.

| tier | point lights (lit, shadow casting) catalog / model | draw calls per s catalog / model | JS ms per s catalog / model | geometries catalog / model | programs catalog / model |
|---|---|---|---|---|---|
| Eco | 0 (0, 0) / 0 (0, 0) | 4,715 / 4,715 | 32 / 36 | 186 / 187 | 18 / 19 |
| Light | 4 (4, 0) / 4 (4, 0) | 10,041 / 10,041 | 67 / 63 | 193 / 194 | 23 / 24 |
| Balanced | 20 (20, 9) / 20 (20, 9) | 130,932 / 112,113 | 445 / 467 | 273 / 268 | 65 / 69 |
| Detailed | 20 (20, 9) / 20 (20, 9) | 138,120 / 111,648 | 497 / 468 | 276 / 269 | 73 / 77 |

A model light takes its place in the same `lampRank` line: the real light counts and the 9 shadow casters of each tier are identical. Each model light adds one glow material clone per placed copy and no mesh; JS is within noise of the catalog lamps. Not measured: heap over time (the one-shot readings, 60 to 136 MB, moved with garbage collection more than with the scene), a Raspberry Pi, a real Home Assistant, 20 distinct models.

## Model texture skins and Split parts

Headless Chrome 150 (Apple M1 Max, ANGLE Metal), production build, a copy of the owner's plan on Eco, synthetic GLBs, GL calls counted by wrapping the context (relative numbers only). Ten copies of a 3 primitive cabinet: plain 155 draw calls in the last pass, with ten different skins (two uploads, eight looks, four box projected) 155; triangles, geometries (727) and shader programs (67) unchanged; the skins created 8 GL textures once (the distinct pictures), nothing per frame. A 4096 px upload is stored at 2048 px and drawn at 512 px (Eco) or 2048 px (Balanced). Splitting: part detection of a 100k triangle merged mesh took 16 to 24 ms in Node and the import form showed "This model has 50 parts" 522 ms after choosing the 3 MB file (no long task over 50 ms). Details and limits: [models.md](models.md), "Changing textures" and "Splitting a model into parts".
