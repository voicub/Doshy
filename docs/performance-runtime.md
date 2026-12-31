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

## Many models: what the budget counted, what is drawn, what was changed

Measured on an Apple M1 Max (ANGLE Metal, headless Chrome 150, 1366x768, a copy of the owner's plan: 173 items, 12 imported models and a car; the machine was shared and heavily loaded, so compare rows of one table, not absolute milliseconds). Bench: `scripts/perf/runtime-bench.mjs --flags --use-angle=metal --viewport 1366x768 --busy --view live --shots <dir>` (new options: `--flags`, `--busy`, `--view`, `--ls`, `--shots`; per pass triangles, GPU time from `EXT_disjoint_timer_query_webgl2`, triangle attribution by owner), stress plans from `scripts/perf/model-stress-plan.mjs` (`copies`: 10 rooms with one copy of each of the 12 models, 132 imported copies; `rooms`: 50 rooms, 411 items), pixel comparison `scripts/perf/pixel-diff.mjs`.

**What 400k counted**: every placed copy at the tier's level (near, or far on Eco and Light), ignoring what the camera sees. What the owner's plan really draws per frame at Balanced before any change: 5,229 draw calls, 1.20 M triangles, 46.6 ms of JS and 67.9 ms of GPU per frame; the imported models were 135k of the 410k triangles of one scene pass.

**Finding 1, one refracting glass material doubled every frame.** A single transmissive material (the washing machine porthole, `KHR_materials_transmission`) makes three.js draw all opaque objects a second time into a picture the glass samples: 1,916 draw calls and 310k triangles per frame on Eco with it, 975 and 156k without, and its shader needed more texture units than a lit material may have (a compile error in the console). `model-glass.utils.ts` now draws such glass as plain see-through glass on Eco, Light and Balanced (`knobs().glassTransmission`; Detailed and Ultra keep real refraction). Balanced, owner plan: 5,229 to 3,358 draw calls, 1.20 M to 0.67 M triangles, 46.6 to 28.3 ms JS, 67.9 to 45.8 ms GPU.

**Finding 2, level of detail by size on the screen** (`screen-lod.utils.ts`, `model-lod.runtime.ts`, `model-lod-driver.tsx`): a model draws its near level while it is big, its far level (about a sixth of the triangles) below `TIER_LOD[tier].farPx` pixels across (Balanced 90, Detailed 60, Ultra 40, hysteresis 20 percent), nothing under 3 pixels; Eco and Light always draw far as before. Imported triangles in the Live view at Balanced: 134,663 to 81,973.

**Finding 3, batching** (`batch-registry.runtime.ts`, `batch-scope.tsx`, `batched-parts.tsx`, `batched-model.tsx`, `knobs().batching`, OFF by default; `localStorage['doshy.batching'] = 'on'` turns it on, `'off'` forces it off): still catalog parts and imported model copies nobody picks are instances of `BatchedMesh`es (one multi draw call per material look, shadow passes included), their matrices read once per frame from the scene graph. Two things measured the hard way: (1) the batch adds 2 texture units to a material's shader (3 with an instance colour), and a lit shader has the sun's shadow, the environment and up to 9 point light shadow maps on top, so a material with 3 pictures does not fit in 16 units; a first version that counted too little made three.js warn "Trying to use 17 texture units" on every draw and froze the page, and its early "wins" were wrong. The guard now counts 3 scene units and 2 or 3 batch units; materials that do not fit, and instance colours where the third unit does not fit (each colour is then its own batch), stay or split. (2) At Detailed and Ultra the parts carry a normal map as well (3 pictures), so almost nothing is batchable there: batching does nothing at those tiers. Owner plan, Live view, no HA churn, batching off to on (both with the glass and level of detail changes; machine loaded, so JS milliseconds are noisy): Eco 1,176 to 847 draw calls, JS 8.9 to 8.8, GPU 2.2 to 2.5; Light 1,183 to 848, JS 11.3 to 8.5; Balanced 2,858 to 1,949, JS 31.6 to 31.9, GPU 38.8 to 31.9; Detailed 6,361 to 6,286; Ultra 6,368 to 6,375. Triangles are unchanged by batching. Pixels: screenshots of the Live view with batching off and on differ by film grain, edge pixels and the swaying bedroom curtain (0.4 to 1.3 percent of pixels over a threshold of 24 of 255). Checked in a browser at Balanced with the flag on: the pointer targets are the same 15 (furniture view) and 46 (Live view) as with it off, moving a piece moves exactly its 9 instances, undo restores them exactly, tilting (rz) moves them, deleting removes its 9 and undo brings them back, the cut-away toggle changes nothing, no console errors. Not checked: walkthrough, embed and guest pages, desks and riders, racks, cloth curtains, model lights, tinted and skinned copies and the phone tier, so the flag stays off.

**Not built, measured to be small or out of reach**: GPU instancing of tinted copies (one placed copy of the couch is painted; whole-model tint through instance colour is possible and not done), a billboard impostor level (far level plus the 3 pixel cull covers the cases seen), occlusion culling of rooms behind cut-away walls (the cut-away walls are low, nothing is hidden by them), static shadow maps (the sun's map is already redrawn only when a caster moves), and sub-pixel shadow casters.

**Stress plans (draw calls / triangles per frame / JS ms / GPU ms), before and after** (after = glass fix, level of detail and batching ON; Chrome on Metal, 1366x768, Live view, shared loaded machine):

| plan, tier | before | after |
|---|---|---|
| copies (132 imported copies, 291 items), Eco | 3,538 / 1.37M / 19.4 / 4.4 | 1,222 / 0.49M / 13.8 / 3.1 |
| copies, Light | 3,487 / 1.41M / 23.1 / 7.6 | 1,246 / 0.53M / 13.1 / 4.3 |
| copies, Balanced | 7,248 / 4.87M / 53.9 / 67.9 | 2,854 / 1.23M / 46.7 / 41.3 |
| copies, Detailed | 9,255 / 6.82M / 74.4 / 132.6 | 7,733 / 3.46M / 74.1 / 80.3 |
| copies, Ultra | 9,262 / 8.11M / 72.9 / 109.2 | 7,766 / 4.59M / 81.9 / 82.3 |
| rooms (50 rooms, 411 items), Eco | 6,794 / 1.21M / 39.1 / 4.6 | 2,667 / 0.45M / 18.8 / 3.1 |
| rooms, Light | 7,146 / 1.34M / 43.6 / 7.9 | 2,870 / 0.52M / 25.7 / 5.2 |
| rooms, Balanced | 14,694 / 4.39M / 83.7 / 80.2 | 5,863 / 1.19M / 58.1 / 37.4 |
| rooms, Detailed | 18,749 / 6.41M / 89.5 / 85.9 | 16,988 / 3.54M / 116 / 89.8 |
| rooms, Ultra | 18,755 / 7.94M / 113 / 109.5 | 17,007 / 4.97M / 120 / 111 |

Whole-frame triangles include the sun and lamp shadow passes, the foliage and the second scene pass the post stack draws; they are not the models' share. The meter's "drawn" figure for the models alone is what the 400k budget is about; the stress plans were not read through the meter, so whether the models alone stay under 400k at Balanced on them was not measured (with 132 copies at near level the placed worst case is about 1.5M, so it is over until the level of detail and Fit to budget act). Detailed and Ultra gain from the glass-free passes and level of detail only where the first number fell; their JS did not improve (the measuring machine was loaded, 20 to 40 percent noise on JS). Owner plan after (batching ON, Live view): Eco 847 / 143k / 8.8 ms, Light 848 / 164k / 8.5, Balanced 1,949 / 522k / 31.9, Detailed 6,286 / 1.88M / 63.2, Ultra 6,375 / 2.74M / 65.1; against the baseline of Eco 2,205, Light 2,072, Balanced 5,229, Detailed 6,977, Ultra 7,022 draw calls.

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

## Talking to Home Assistant

What Doshy asks of Home Assistant (HA) and of its own server, measured on 0.10.2, what 0.10.3 changed, and the numbers before and after. The behaviour (shared WebSocket, live states, stale answers, log lines, the switch to turn it off) is described in [home-assistant.md](home-assistant.md), "How Doshy talks to Home Assistant".

### Method

- **A counting fake HA** (`scripts/perf/fake-ha.mjs`, new parts in `scripts/perf/fake-ha-faults.mjs`): REST calls per path, WebSocket connections opened and closed, commands per type, `state_changed` events pushed; faults: `--latency <ms>`, `--fail-rate <0..1>`, `--ws-stall <ms>` (every WebSocket command except `ping` is held that long: a busy core that is still connected), `--churn <n>` (n sensors change every second), `POST /__restart { downMs }` (every socket destroyed, the port closed for `downMs`). 1200 entities, 5 ms latency unless stated, plus the owner's lab and homelab fixtures so racks have something to show.
- **Doshy**: a production build run as the standalone `server.js` the add-on runs (`HOUSEY_AUTOMATION=off`), on a copy of the owner's database. Never the owner's data or Home Assistant. BEFORE is the 0.10.2 tree, AFTER the 0.10.3 tree.
- **Real browser** (`scripts/perf/ha-browser-audit.mjs`): headless Chrome 150, one cold context per page kind, every request through the DevTools protocol (per route per minute, the first 15 s apart), a second tab put in front for "hidden" (`document.visibilityState` checked, the page's own `visibilitychange` events recorded), and a cross-origin parent page for the scrolled-out card (`scripts/perf/ha-browser-scroll-proof.mjs`).
- **Virtual pages** (`scripts/perf/ha-traffic-bench.mjs`, patterns copied from that audit in `scripts/perf/ha-patterns.mjs`): N polling loops against the real server, so 1, 4 and 8 pages, a stalled or restarted HA and a 30 minute soak are affordable. They are not browsers; the browser rows are.
- **Machine load**: 10 cores at a load average of 140 to 420 for most runs (other audits ran at the same time), 22 to 27 for the runs marked solo. Request, connection and command counts are exact; latencies, CPU and memory of the loaded runs are only good for a back to back comparison. Per hour figures are linear extrapolations of 300 to 900 s runs.

### What 0.10.2 asked (audit, 120 s steady after the page settled)

| page | `/api` per min | HA REST per min | HA WebSockets opened per min | HA WebSocket commands per min |
|---|---|---|---|---|
| main tab `/` | 31.0 | states 18, template 0.5, calendar 1 | 4 | notifications 2.5 (one NEW socket each), the 4 registry lists once |
| embed `view=room:Office` | 22.5 | states 19 | 0 | none |
| embed `view=3d` | 21.0 | states 20 | 0 | none |
| embed `view=rack` (the plan has no rack: whole plan) | 23.4 | states 19.4 | 0 | none |
| embed `view=rack&panel=1` | 21.5 | states 20 | 0 | none |
| wall display | 28.0 | states 18.5, calendars 1.5, history 0.5 | 2 | notifications 2 |
| mobile dashboard `/m/1` | 26.0 | states 17, template 0.5 | 0 | none |
| mobile kiosk | 24.0 | states 20 | 0 | none |

Findings:

1. **An embedded card asks for nothing but `/api/ha/states` every 3 s** after its one-time load (settings, dashboards, plan, pieces, areas, a car model). No notifications, no registry, no history. The suspicion that cards poll notifications did not reproduce at 0.10.2. Notifications come from the main page (the bell, every 30 s), the wall display (the same page) and the mobile ticker card (every 60 s).
2. **Only notifications used a WebSocket**, a new one for every read: connect, handshake, one command, close, 2 a minute per open main page, plus 4 registry commands each time the main page loads.
3. **HA REST `/api/states`**: 20 a minute with one open page, 40 with several (the 1 s server cache is the cap).
4. **Hidden tabs were already quiet** for the states poll, the bell and the calendar (0 requests of any kind in 60 s for every page kind), but about 20 other pollers (history, energy, series, forecast, presence, pressure card, camera, curtain status, homes, guest pages, plan sync...) kept going or used their own timers.
5. **The log bursts reproduce.** With the HA WebSocket held for 30 s, every notifications poll waited its 5 s timeout, answered `200 { notifications: [], error: true }` (the last good list was lost) and logged its own line. 8 main tabs in step: 239 lines in 900 s (about 960 an hour) with up to 8 identical lines in the same second, which is the owner's burst of 4 to 5; 1 main tab and 7 cards: 30 lines (120 an hour). The cause is the log call in the route: every request that joined one failed call logged it, and the failed call came back as an empty list.
6. **HA restart** (closed for 40 s): `/api/ha/states` answered 502 for the whole 40 s, one log line, then one new WebSocket per notifications poll.
7. **Soak** (8 pages, 30 minutes): RSS 165 to 195 MB (peak 229), heap 38 to 68 MB, no trend. No leak at 0.10.2.

### What changed

- **One shared WebSocket** per HA: `src/core/services/home-assistant/ha-ws-session.utils.ts` (multiplexed commands, one handshake, reconnect with pauses of 1 s to 15 s, ping after 30 s of silence, closes itself after 5 minutes idle, no retry storm after a refused token), `ha-ws-pool.utils.ts` (one per HA and token, on `globalThis`), `ha-ws-command.utils.ts` (`wsCommand` keeps its signature and callers).
- **Live states**: `ha-state-mirror.utils.ts` keeps the entity list up to date from `state_changed` events (a full `get_states` every 5 minutes and after every reconnect); `src/features/devices/data/ha-states.gateway.ts` serves `/api/ha/states` from it (shaped and hashed at most once a second), with REST as the fallback. The curtain automation reads it when a page keeps it alive.
- **Answers that survive a slow HA**: `ha-guarded-cache.utils.ts` (single flight, TTL, last good answer served after a failure, instantly while a probe runs in the background), `ha-breaker.utils.ts` (3 failures open it, pauses of 2 s doubling to 15 s for states, 30 s for notifications, 60 s elsewhere, one probe at a time), timeouts under the browser's 15 s (WebSocket 12 s, REST 8 s). Used by notifications, states, areas, the registry and the calendar.
- **One log line per incident**: `ha-log-throttle.utils.ts`.
- **Browser**: `src/core/utils/poll.utils.ts` (`startPolling`: no tick while the page is hidden, one at once when shown, chained timers with +/- 20 percent jitter) replaced the hand written timers of 25 pollers; `src/core/utils/in-view.utils.ts` keeps an embedded card from asking while the dashboard around it has scrolled it out of view; the connection chip says **Home Assistant is slow** when the states are stale.
- **Integration** (`custom_components/doshy/panels.py`): retries at start, see [home-assistant.md](home-assistant.md), "Staying in step".

### Before and after

HA side per minute, virtual pages (1 main tab and N-1 cards), 180 s, exact counts:

| pages | REST `/api/states` before | after | HA WebSockets opened before | after | WebSocket commands after |
|---|---|---|---|---|---|
| 1 | 20 | 0 | 2 | 0 | notifications 2 |
| 4 | 40 | 0 | 2 | 0 | notifications 2 |
| 8 | 40 | 0 | 2 | 0 | notifications 2 |

The same with the patterns of the old and the new pages and with `--churn 5` (about 296 events a minute pushed over the one WebSocket, 0 REST, about 1 KB a minute of HA bytes out against about 1.4 MB a minute of REST before). Browser facing `/api` per minute is the same for the same pattern (26, 86, 166); the new pages ask slightly less (24.6, 80.5, 155.9) because a tick now waits for the one before.

Real Chrome, 120 s steady (the first number is 0.10.2):

| page | `/api` per min | HA REST per min | HA WebSockets opened per min |
|---|---|---|---|
| main tab | 31.0 to 21.5 | states 18 to 0 | 4 to 0 |
| embed room | 22.5 to 15.5 | states 19 to 0 | 0 |
| embed 3d | 21.0 to 17.0 | states 20 to 0 | 0 |

With the machine at a load of 20 to 30 and 8 pages (120 s): REST 40 to 0, WebSockets opened 2 to 0, `/api/ha/states` p50 / p95 7.9 / 35 ms to 9 / 25 ms, server CPU 4.7 to 4.0 percent of a core, RSS 243 to 229 MB (end of the run). With HA at 300 ms (4 pages) the REST reads went from 20 to 0 a minute; the latencies of that run (p95 453 ms to 813 ms) were taken at a load of 270 and are not a verdict.

A stalled HA (every WebSocket command held 30 s from the 60th second; REST healthy):

| run | log lines | most identical lines in one second | notifications answered | notification wait p50 / p95 / max |
|---|---|---|---|---|
| 0.10.2, 1 main tab + 7 cards, 900 s | 30 (120 an hour) | 1 | empty list + error | 5.07 / 5.5 / 5.9 s |
| 0.10.2, 8 main tabs in step, 900 s | 239 (960 an hour) | 8 | empty list + error | 4.95 / 5.8 / 6.3 s |
| 0.10.3, 1 main tab + 7 cards, 900 s (loaded) | 2 (8 an hour) | 1 | last good list, `stale: true` | 0.27 / 3.8 / 4.4 s |
| 0.10.3, 8 main tabs in step, 900 s (loaded) | 2 (8 an hour) | 1 | last good list, `stale: true` | 0.63 / 9.8 / 13.4 s |
| 0.10.2, 8 main tabs in step, 300 s, solo | 80 (960 an hour) | 8 | empty list + error | 4.87 / 5.1 / 5.2 s |
| 0.10.3, 8 main tabs in step, 300 s, solo | 1 (12 an hour) | 1 | last good list, `stale: true` | 0.006 / 1.1 / 3.2 s |
| 0.10.3, 8 main tabs in step, 900 s, solo | 2 (8 an hour) | 1 | last good list, `stale: true` (240 of 247) | 0.012 / 0.8 / 12.0 s |

The two log lines of the 0.10.3 runs are the first failure and one `(x13 in the last 10 minutes)` summary. The first poll after the stall begins still waits for the first failed call (up to 12 s on a loaded machine, 3.2 s solo); every later one is answered at once from the last good list while a probe runs in the background. The states polls of the loaded runs waited more than 1 s in 23 to 36 percent of the polls and 20 of them hit the browser's 15 s limit; the solo runs (load 25 to 45) had 39 of 796 and 70 of 2214 above 1 s (0.10.2: 26 of 799) and none at the limit, so that was load (the probe saw its own process stopped for up to 34 s), not the code. During the stall HA is still asked: its REST `/api/states` about 21 a minute (the live copy cannot resync while the WebSocket commands hang, and after 6 minutes without a full list the states fall back to REST, which still works), and a `persistent_notification/get` and a `get_states` roughly every minute as the probes.

HA closed for 40 s and then back (4 pages, loaded):

| | `/api/ha/states` during the 40 s | first fresh answer after HA is back | log lines |
|---|---|---|---|
| 0.10.2 | 502 for 40 s | 0.2 s (the next poll) | 1, then a new WebSocket per notifications poll |
| 0.10.3 | 200 with `x-doshy-ha-stale-at` for 40 s (39 answers, no error) | 10 s | 6: `websocket: Could not reach Home Assistant`, `states: ...`, `notifications: ...`, and one `answers again` for each |

Soak, 8 pages, 30 minutes, churn 3 (`--churn`): 0.10.2 RSS 165 to 195 MB (peak 229), heap 38 to 68 MB, CPU 4.5 percent of a core on a loaded machine, 6 log lines (the boot banner). 0.10.3 (solo, load 28 to 45): RSS 141 to 173 MB after the first minute (310 MB in the first sample, while the 8 pages loaded their plans), heap 39 to 44 MB (peak 61), CPU 4.1 percent of a core, 5 REST reads of HA in total (all at the start, flat for 30 minutes) and 1 WebSocket that was never reconnected, 6 log lines (the boot banner). No trend in memory.

Embedded card, real Chrome, second tab in front (`--proof`): no `/api/ha/notifications` in the whole run; 0 requests of any kind in 60 s hidden and none between the page's own `hidden` and `visible` events; the first states request 1 ms after the `visible` event (0.10.2 gave two, at 1 ms and 967 ms); with the card in a cross-origin frame scrolled below the fold of a parent page: 0 states requests in 30 s, one within 1.5 s of scrolling it in (twice), 3 in 10 s while in view. One of 6 hide cycles in a first run at a load of 400 showed a request started while hidden; it did not repeat and is not explained. Screenshots of the room and whole house cards and of the main page were looked at: they render as before.

Bundle (`npm run check:bundle`, production build): static JS 10,536,730 to 10,535,414 bytes (budget 10,540,000), first load JS 2,317,263 to 2,317,767 (budget 2,320,867), largest chunk 994,449 to 994,978 (budget 995,000: 22 bytes left), gzip 3,498,703 to 3,498,568. Converting 25 pollers to `startPolling` removed more boilerplate than the helper added; the few hundred bytes that landed in the largest chunk are the helper itself.

### Not verified

The owner's real add-on and a real busy HA core (everything above is a fake HA with injected faults); the Supervisor's WebSocket proxy under a chatty home (a home that changes hundreds of entities a second sends more events than REST reads at 1 a second would have carried: the typical home is far below that, the switch is `DOSHY_HA_SHARED_WS=off`); the wall display in real wall mode (the `.wall` element was absent in the audit run, so that row is a plain main page); a rack view on a plan that has a real rack; the offline worker's own requests; anything longer than 30 minutes; the per hour log figures (extrapolated).

## Exploded view

Cost of the exploded view (src/features/scene3d/presentation/exploded-driver.tsx, docs/plan-editor.md "Exploded view"). Assembled it is a position write per layer group on each drawn frame and nothing else; the driver returns at once when the amount has settled and asks for no frames. Lifted it adds the roof (and, for a house without one, one instanced ceiling slab) to the draw: no other draw call, and the layer groups are transforms only. Measured in a dev server (Chrome 150 headless, ANGLE Metal, 1366x768, a copy of the owner's one storey plan, a loaded machine, so compare the rows of one table): Eco 1056 draw calls and 9.7 ms JS per frame assembled, 1073 and 10.4 ms lifted (Layers, 0.6), and exactly the same 1056 calls again after folding back; Balanced about 4580 calls and 46 ms assembled against 4650 and 46 ms lifted (dev build, every pass counted). Every static mesh matrix (859 of 869 meshes do not move on their own) is identical after a lift and fold. Not run: a production build bench, a real GPU or a Pi.

## Volumetric light

Cost of the volumetric layer (`knobs().volumetric`, docs/visual-direction.md "Light"). Method: the owner's plan copy in a /tmp worktree, production build, Chrome 150 headless on an Apple M1 Max through ANGLE Metal, 1366x768, Live view, six lamps lit by a fake Home Assistant, sun 25 degrees on the south windows, volumetric light switched Off and Automatic in the same page (`quality.setVolumetric`) three times each, medians. The machine was shared with other heavy work, so GPU milliseconds are wide (Detailed and Ultra spread by 50 ms or more between identical runs) and only draw calls are exact.

- **Draw calls added** (counted in the scene graph, visible renderables of the layer, Off against Automatic): Light 2 (one lamp cone, one halo), Balanced 7 (five sun prisms, one cone, one halo; the floor patches are extra, at most one per prism), Detailed 15 with six lamps lit (4 with none lit; God rays add their own 3 fullscreen draws). An unlit lamp or an opening the sun does not shine through draws nothing at all: the old shafts drew two meshes per glazed opening all the time, even at night.
- **Frame cost**: Light 1298 to 1300 draw calls and 3.3 to 4.7 ms GPU in both modes; Balanced day 38.2 ms Off, 39.7 ms Automatic (3027 to 3071 calls, the difference inside the run to run spread); Detailed and Ultra: no difference resolvable from the spread (about 250 ms GPU and 6,900 calls in both on this loaded machine: that plan at Detailed is dominated by the model and shadow passes, not by this layer).
- **Shader programs**: Light +1 to +8 and Balanced +7 to +10 against Off in the per page census (cones share one program per variant, the prisms one program, the halos the sprite program; the spread comes from other pieces compiling during the run).
- **Nothing is asked of the frame loop**: no `keepAlive`; the drift and motes show while other motion draws frames.
- **Not measured**: a real GPU other than the M1 Max, software GL, a Raspberry Pi, a phone. Eco has none of it by default (Eco draw calls were 1194 Off, 1193 Automatic).

## PBR materials by tier (0.12.0)

`knobs().pbr` (`basic` Eco and Light, `standard` Balanced, `full` Detailed and Ultra; `src/core/lib/quality.store.ts`) decides how much of a physically based material is drawn: roughness only, + metalness and the specular gain, + clearcoat and sheen (docs/visual-direction.md "Materials", docs/catalog.md). Materials are cached by look rounded to 0.05 steps and colour, so the cache stays bounded whatever the owner's Surface sliders do (`uniqueMaterials` in the bench: 747 / 747 Eco and Light, 605 to 605 Balanced, 664 to 667 Detailed and Ultra).

Method: the harness of this work (`/tmp/pbr-shots`, not in the repo), production builds of git HEAD `d9ac661` and of a copy carrying only this work, a copy of the owner's plan "Home" (190 items), Chrome 150 headless on ANGLE Metal (Apple M1 Max), 1366x768, fake Home Assistant, fixed cameras (overview, desk, overview at night with lamps on, first person), 8 s windows. The machine was shared with two other agents' builds and browsers, so frame JS and GPU milliseconds below are NOT comparable between the two runs (they run 20 to 50 percent lower in the second run, which came at a quieter time); draw calls, triangles and programs do not depend on load.

| tier | draw calls overview day, before to after | programs overview day | textures |
|---|---|---|---|
| Eco | 1059 to 1059 | 47 to 45 | 102 to 103 |
| Light | 1060 to 1060 | 76 to 77 | 107 to 107 |
| Balanced | 2618 to 2381 | 134 to 156 | 179 to 178 |
| Detailed | 5844 to 5280 | 122 to 177 | 199 to 200 |
| Ultra | 6176 to 6181 | 130 to 180 | 197 to 198 |

The draw call differences are the model level of detail switching with the frame (they move by the same amount in repeat runs of one build), not the materials: no mesh and no pass was added. Programs grow where the tier draws layers: coated finishes are physical materials and a gain define is part of the program. That bench ran with three gain values; one value (2.2) was chosen afterwards and measured with a separate program census of the Detailed overview (three repeat loads each, programs after the scene settled): HEAD 137, 146, 141; three gain values 175, 183, 194; one value 162, 168, 172. About 25 more programs at Detailed and Ultra, 20 at Balanced, none at Eco and Light. Program counts move by 10 to 20 between loads of the same build (models finishing at different moments), so treat them as a range. Eco and Light pictures are unchanged: mean difference to the baseline 0.13 and 0.30 (sum over three channels of 0 to 765, the noise of drifting dust and plants), against about 6 at Balanced, Detailed and Ultra.

Not measured: a Raspberry Pi, a real GPU other than this Mac, frame time under a quiet machine for both builds back to back.
