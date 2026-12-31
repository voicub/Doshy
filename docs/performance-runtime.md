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

## Idle and long sessions (0.12.1)

What a tab costs when nobody touches it, and what was changed. Harness: `scripts/perf/idle-soak.mjs` (+ `idle-soak-hooks.mjs`, pure parts tested in `test/core/utils/shared-clock.utils.test.ts` and friends): CPU of the renderer, GPU and browser processes from `SystemInfo.getProcessInfo` (percent of one core, so a number over 100 is more than one core), React commits, drawn frames, timers alive and where they were made (`setInterval` and `setTimeout` call sites), fetches, long tasks, heap after a garbage collection at every sample (slope in MB per hour), DOM nodes, listeners, geometries, textures, programs. Phases: `static`, `unattended` (waits until nobody has touched the page for 5 minutes), `hidden`, `orbit`, `panels`, `cycle` (adds and removes 200 pieces again and again), `--cpu <n>` throttle, `--lsjson` for localStorage seeds (the wall display), `--attribute` for React components by name.

Method: production build of git HEAD `8bbb3d7` (`next build --no-mangling`) and of the same tree with this work, both `next start` on copies of the owner's database (190 items, 14 rooms, racks, a showroom of imported pieces), `scripts/perf/fake-ha.mjs --churn 50` (50 entities change every second) feeding both through the server's shared WebSocket, one private headless Chrome 150 with `--use-angle=metal` (Apple M1 Max), 1366x768, Live view, clock frozen to 2026-06-21 14:00 (summer, the garden sways), nothing touched. CPU is process time, so it does not depend on how loaded the machine is, but a scene that is CPU bound draws fewer frames when the machine is busy: compare only rows measured back to back. Spread between the 3 runs of each baseline row was under 10 percent except Ultra (64 to 86 percent of a core).

Baseline, HEAD, nothing touched (median of 3, 40 s windows; renderer / GPU process, percent of a core):

| tier | renderer % | GPU % | frames/s | DOM commits/s | timers alive |
|---|---|---|---|---|---|
| Eco | 8.0 | 4.7 | 4.4 | 4.1 | 20 |
| Light | 17.4 | **48.8** | 6.1 | 4.3 | 21 |
| Balanced | 108.5 | 119.6 | 35.6 | 4.4 | 24 |
| Detailed | 108.5 | 147.1 | 18.6 | 4.0 | 24 |
| Ultra | 79.3 | 99.3 | 14.1 | 4.7 | 24 |

A hidden tab: no frames and no timeouts, but 1.5 to 2.3 DOM commits a second (the 500 ms media progress tick and the 1 s sensor clock did not stop). Heap after GC at 40 s windows moved within noise; no leak shows below 5 minutes (a 30 minute soak was not run, see "Not verified").

### Findings

1. **Two 5 px presence dots cost 40 percent of a core of the GPU process on every tier from Light up.** The HUD's glass panels blur the 3D canvas under them (`backdrop-filter`); the `occ-pulse` animation of the room chip dot and the live bar dot runs for ever, so the browser composes the blurred HUD again 60 times a second even when the scene draws 6 frames a second. Measured on the same page back to back at Light: GPU process 50.1 percent; both endless animations paused 10.4 percent; backdrop blur off as well 6.1 percent (browser process 2.0 to 0.5 percent). Eco already drops them (`html[data-lite]`).
2. **The scene never reached its ambient rate on Balanced and up.** `owner` (the full rate) was true most of the time: a frame nobody asked for (a React commit of the scene, the rack LED blink repainting every 160 ms with `invalidate()`, about 3 a second here) pokes a 300 ms settle burst, and the bursts overlapped. Measured: 26 planned and 3 unplanned frames a second at Balanced; with a poke every 330 ms the pacer was in "owner" mode about 80 percent of the time. At Eco the same mechanism is the whole 4.4 frames a second (0.5 scene commits a second times a 9 frame burst).
3. **Timers**: 24 intervals alive at Balanced, 13 of them the sky hook's own 30 s timer (one per caller), the others one `useNow` timer per caller, all running in a hidden tab.
4. **Something playing** re-rendered the mini player twice a second (2.3 of the 4.1 commits a second at Eco).

### Changed

| change | where | result |
|---|---|---|
| One shared timer per period, none while the page is hidden, one catch-up tick when it is shown (`subscribeClock`); `useNow`, `useSky` and four hand written clocks use it | `src/core/utils/shared-clock.utils.ts`, `src/core/hooks/use-now.ts`, `use-sky.ts`, `glance-parts.tsx`, `routines-panel.tsx`, `home-health-panel.tsx`, `rack-door-chip-history.tsx` | timers alive 24 to 11 (Balanced), 20 to 9 (Eco); hidden tab 1.5 to 2.3 commits a second to 0.0, 0.2 to 0.7 percent of a core |
| Mini player: 2 s tick, the bar glides with a CSS transition | `src/features/devices/presentation/mini-player.tsx`, `media.css` | DOM commits at Eco 4.1 to 2.2 a second (Balanced 4.4 to 2.6) |
| `keepAlive(shadowsMoved, everyMs)`: a mover says how slow a frame rate it is happy with; the fastest request in a frame wins | `src/core/lib/frame-pacer.utils.ts` | water drift and cloud shadows ask for 10 a second (`SLOW_MOTION_MS`), the cloud shadows only while they show (they asked for frames all night) |
| Calm air (under about 0.3 m/s) asks for no frames; a light breeze (under about 3 m/s) 20 a second | `src/features/vegetation/domain/sway-pace.utils.ts`, `foliage-driver.tsx` | a calm garden idles like a still room |
| Ambient rate for every tier (Eco 10, Light 20, Balanced and up 30 a second) | `framePolicy` | no measured change here (a Balanced frame costs 30 ms, the loop is CPU bound at 30 fps already); halves the cost where a frame is cheap (60 fps screens) |
| **Unattended** (no touch, key or wheel for 5 minutes, `PACE.unattendedAfterMs`): ambient motion draws at 15 a second (Balanced and up) or 5 to 10, a heavy scene backs off to at most 30 percent of a core by the cost of its last frames (never below 5 a second), and the settle bursts of scene changes count as ambient; a touch brings everything back at once | `frame-pacer.utils.ts`, `frame-driver.tsx` (a finger on a panel counts as being there) | see below |
| `data-unattended` on `<html>` after the same 5 minutes stops the decorative endless pulses of the HUD (the Eco list); the glass blur stays | `src/core/components/ui/lite-class.tsx`, `lite.css` | Light GPU process 49.8 to 10.3 percent |

Unattended results, same page and fixture (single runs; "before" is the baseline row above, the numbers are not from the same minute):

| tier | before: renderer / GPU % (frames/s) | unattended: renderer / GPU % (frames/s) |
|---|---|---|
| Light | 17.4 / 48.8 (6.1) | 14.1 / 10.3 (4.7) |
| Balanced | 108.5 / 119.6 (35.6) | 39.9 / 34.6 (12.8) |
| Ultra | 79.3 / 99.3 (14.1) | 43.4 / 48.6 (7.7) |

The first Balanced to Ultra runs with the duty cap but without the settle rule showed no gain (Balanced 93.9 / 77.0, Detailed 104.8 / 108.5, Ultra 88.5 / 97.1): the settle bursts of finding 2 kept the owner rate on. The Balanced and Ultra rows above were measured with the settle rule after shortening the unattended threshold to 15 s in the test build (`PACE.unattendedAfterMs` is 300 000 in the tree); Detailed was not re-measured with it. Attended, the numbers are unchanged within noise (Eco 8.7 / 5.1, Light 17.1 / 49.8, Balanced 100.7 / 114.8, Detailed 111.1 / 153.9, Ultra 87.5 / 111.4 percent): what a person watches is not changed, only an unattended page is slowed.

### Tried and dropped, or not done

- **Backdrop blur off** at Light and up: GPU 6.1 instead of 10.3 percent unattended, but the glass look is the design; not done.
- **Per label React roots into one tree** (`declutter-marker.tsx`): the labels render into their own DOM roots because the scene's reconciler cannot host DOM children; a portal does not work there. A registry plus one DOM tree would cut about 1.5 commits a second; not done.
- **Rack LED blink** (`rack-leds-mesh.tsx` invalidates from a 160 ms interval, the source of most unplanned frames at Balanced and up on a plan with busy racks): it should ask for frames from a frame callback with `keepAlive(false, 160)`. It is another agent's file; not changed. With the unattended settle rule it no longer keeps an unattended page at full rate.
- Embedded card scrolled out of view: the experiment script was written, not run (see below).

### Not verified

A 30 to 60 minute soak (heap slope, frame time drift, GC pauses) and the add and remove cycle of 200 pieces (geometries, textures, programs back to the start) were not run: the harness has both phases (`--phases static:1800`, `cycle:600`). A Pi, a real phone, a real GPU other than the M1 Max, a real Home Assistant, the wall display page (`--lsjson '{"housey-wall":{"state":{"on":true,"startMin":0},"version":1}}'`), an embedded card in a cross-origin frame out of view, CPU throttled (`--cpu 6`) pacing. The ambient 30 a second cap and the 15 a second unattended rate change how swaying plants and fans look; judge it by eye on your screen. The unattended threshold of the settle rule was tested at 15 s, not at the shipped 5 minutes.

## Frame cost audit (0.12.1)

Method: production builds (`next build --no-mangling`) of git HEAD and of the changed tree in /tmp worktrees, copies of the owner's database (plan "Home", 190 items, 32 models), Chrome 150 headless through ANGLE Metal on an Apple M1 Max, 1366x768 at device pixel ratio 1, Live view, fake Home Assistant (`runtime-bench.mjs idle`, 6 s windows, 3 runs per cell, median and [min-max]). **The machine was shared with other heavy work (load average 10 to 14): GPU and JS milliseconds spread 20 to 100 percent between identical runs, and the idle scenario's per frame averages swing with whether the sun's shadow map was redrawn in the window, or whether the models had finished loading (a run where "Import it in my pieces" labels were still up is not comparable: the benchmark now settles on that, but a 120 s cap can still end a run early). Draw calls of the main pass, visible meshes, triangles of a fixed redraw and the alternating micro benchmark below are what is trusted.** Stress plans were generated again from the 190 item plan (`copies`: 500 items, 341 imported; `rooms`: 430 items, 64 rooms), so they are bigger than the numbers of "Many models" and are not comparable to them.

Baseline (HEAD, batching off), owner plan, calls / triangles / JS ms / GPU ms per frame, 3 runs: Eco 1421 / 252k / 7.8 / 2.4; Light 1237 / 236k / 9.4 / 2.7; Balanced 2711 / 597k / 23.7 / 27.7; Detailed 6444 / 2338k / 56.8 / 85.3; Ultra 6472 / 3280k / 50.1 / 111.4.

**Where Detailed's frame went** (stack traces of `renderer.render`): one pass of the renderer drew the scene THREE times: the sun's 4096 shadow map (1843 calls, 607k triangles), the main pass (2054 calls, 812k) and a second full scene pass into the picture refracting glass samples (1973 calls, 808k): `knobs().glassTransmission` is on at Detailed and Ultra, and ONE washing machine in the plan was the only refracting model. Catalog parts were 1276 to 1513 of the main pass's meshes (73 percent of its calls) because textured parts were never baked.

Changes (all default on, no flag; saved plans are untouched):

| change | measured | verdict |
|---|---|---|
| **Refraction by size on the screen** (`LodPolicy.glassPx`, `model-lod.runtime.ts`, `model-glass.utils.ts`): a model's glass refracts only while the model is at least 240 px (Detailed) or 160 px (Ultra) across, else it is the plain see-through glass of Balanced; hysteresis 20 percent; Eco to Balanced never refract | Detailed (3 back to back alternating runs) 6120 to 3560 calls (-42 %), 2228k to 1226k triangles, JS 50.9 to 29.7 ms, GPU 88 to 40 ms, 19 to 32 fps; Ultra (2 runs) 6490 to 4430 calls, 3291k to 2094k triangles, JS 53 to 39 ms, GPU 100 to 74 ms. Looked at: overview identical to the eye (pixel difference 2.3 % against 1.7 % between two runs of the same build: grain, a moving door, label text); at zoom 300 the refraction is back (checked in the page: transmission 0 at 100 and 150 px, 1 at 300) | ADOPTED |
| **Bake textured parts** (`part-bake.utils.ts`, `part-merge.utils.ts`, `item-parts.tsx`, `pbr.utils.ts`): parts with the procedural picture mapping join the baked mesh of their material; the mesh carries each part's own position, normal and scale (`pbrL`, `pbrNL`, `pbrS`) and the shader unwraps from those, exactly as the part's own mesh did; parts that are turned still draw alone | visible meshes Balanced 1747 to 1224, Detailed 1986 to 1363 (-30 %), main pass calls Balanced 1812 to 1257-1289, Detailed 2023 to 1433; alternating micro benchmark at Detailed (main scene with shadows, 8 rounds, same pages): 3876 to 2630 calls, same 1429k triangles, GPU 18.1 to 18.2 ms (no change), CPU 28.8 to 20.5 ms (-29 %; min 17.8 to 14.4). Pixels (grain off, one frame each): Balanced overview 0.11 % over the threshold (label text and plants), Detailed overview 0.31 %, Detailed at zoom 220 0.015 % | ADOPTED |
| Batching (`doshy.batching=on`), retested | Balanced idle: calls -31 % (2691 to 1861), JS 21.4 to 22.8, GPU 30 to 34, fps 43 to 35, textures 175 to 728, programs +24; micro benchmark after the bake (shared origin, so an indicative run): Detailed 2630 to 2144 calls but GPU 12.7 to 17.2 ms and CPU 21.6 to 30.0; Balanced 2369 to 1555 calls, CPU 18.6 to 14.9, GPU 12.1 to 26.7. CPU profile: the saved draw calls are paid back in per instance culling, `compose` and `multiplyMatrices`. At Detailed the real blocker was 3 pictures per procedural material (3 + 3 scene + 2 batch + 9 lamp shadows = 17 of 16 units; a cap of 8 lamp shadows made the sum fit and still batched nothing: those meshes were not baked yet) | DROPPED, stays default off. A `pointShadowLights` knob that cut the lamp shadows from 9 to 8 was written for it and removed again |
| Post stack (micro benchmark `scene-microbench.mjs post`, Balanced at 2049x1152, quiet minute): scene alone 11.9 ms GPU, whole frame 34.4 ms; passes: N8AO 0.6 ms, effect pass 2 (chromatic aberration 2.4, depth of field 4.7, bloom 2.7, tone map, grade, vignette) 8, SMAA and grain 0 to 1, copy 2. At 1366x768 Balanced scene 10.6 / frame 24.5; a loaded run showed 102 ms at 2049x1152 | no pass is both expensive and invisible: nothing changed. At retina sizes the post stack is about two thirds of a Balanced frame's GPU time (depth of field is the largest single effect at 14 %); a visible change (dropping the overview's depth of field) is the owner's call |
| Frame cost of the other candidates | matrix updates are 11 % of Balanced JS (`updateMatrixWorld` 1.1 ms, `multiplyMatrices` 0.8 ms per frame: every autoUpdate object recomposes and forces its children); a safe freeze needs every writer of item transforms (desk riders, tilt, curtains, doors) to mark dirty, so it was not done. Imported models are 12 to 22 % of the triangles, the instanced foliage 346k (Detailed) to 539k (Ultra) triangles by design of the tier; the LOD thresholds were not retuned (no side by side crops made). Sun shadow cadence, ambient frame caps and render on demand belong to the idle work above | not changed |

Programs: Detailed 155 to about 165 (the plain glass variant, once); Balanced unchanged. Imported materials compile about 9 programs per model (LoadPerf measured 153 new programs for the first 17 models): sharing material keys between models is open.

New tools: `scripts/perf/scene-microbench.mjs` (`ab`: alternates pages and draws the main scene a fixed number of times with a GPU timer query; `post`: the post stack against the scene and without each pass and effect) and two scenarios of `runtime-bench.mjs`: `ablate` (the same scene with one part taken away at a time: items by kind, each top level group, shadows, post passes; relative only).

Not verified: the stress plans A/B (a first alternating run had partial model loads and one of the two servers on a port another process held, so its rows are not used; the rooms plan at Balanced went 8741 to 7232 calls, JS 55 to 52 ms, 18 to 19 fps in a run whose models had loaded: the glass and bake changes do little for a plan of small rooms; the 132 copy plan at 30 fps was not reached or measured), device pixel ratios above 1 for the whole frame (only the post stack was), the interaction checklist for the bake in the browser (picking, tint, tilt, groups, desks, racks, curtains, cut-away, levels, walkthrough, embed, guest, exploded view: the baked parts are still children of the same item groups and the picking is analytic or on the item group, but it was not clicked through), a real GPU other than this Mac, a Raspberry Pi.
