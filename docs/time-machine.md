# Time machine

The pieces that let the twin of the house show the past and the physical layers: the **overlay layer registry** and the **Layers pill and sheet**, the **time cursor**, the **history series** every layer shares, the **event feed** (the Events tab of the sheet), and the extensions of the History bar (30 days, jump, step by event). What the user sees of the replay is in [insights.md](insights.md#history-replay); the read-only gate and the replay store are in [replay.md](replay.md). This page is the code and the contract for layer authors.

Everything here is **read only** and keeps nothing: history stays in Home Assistant's recorder (and its long-term statistics), Doshy stores only which layers are on, per plan (`housey-overlay-layers`, a global setting).

## Layers (`src/features/time-machine`)

| layer | files |
|---|---|
| `domain/` | `series.model` (wire model and its checker), `series.utils` (read maths: `valueAt`, `readAt`, `aggregate`, `resampleSeries`, `timeShare`), `series-shape.utils` and `series-statistics.utils` (server: Home Assistant rows and statistics into buckets), `time-machine-query.utils` (the two route queries), `events.model`, `events.utils` (meaning of a state change, filters, lanes, step), `events-shape.utils` (server: logbook lines), `event-scope.utils` (which entities a room, device or the house has), the interfaces, `time-machine.types.ts`, `time-machine.module.ts`, `time-machine.server.module.ts` |
| `data/` | `series.http.repository`, `events.http.repository` (browser); `series.gateway`, `series.usecase`, `events.gateway`, `events.usecase` (server) |
| `application/` | `overlay-layer.registry`, `overlay-layers.store`, `use-overlay-layer`, `time-cursor.store`, `history-series.service` (`loadSeries`, `useHistorySeries`), `events.service` (`loadEvents`), `use-event-feed`, `events-ui.store` (the Events tab's scope, span and filters), `layers-ui.store` (the Layers sheet: open, which tab), `layers-tool.registry` and `events-tool.registry` (the Layers tool and the palette row of Events) |
| `presentation/` | `overlay-layer-host` (3D), `overlay-legend` (the full colour key of a layer, for the sheet), `overlay-options` (Strength and the layer's own controls), `events-tab` (the Events tab body), `event-swimlanes` |

Shell glue: `src/app/_shell/overlay-layers.registry.ts` (one import per layer file), the `OverlayLayerHost` line in `src/features/scene3d/presentation/levels.tsx`, the pill and the lazy `LayersSheet` (`lazy-panels.tsx`) in `dashboard.tsx`, the `layers` panel key of `one-panel.utils.ts`. Allowlisted for other features (`SHARED_KERNEL`): `overlay-layer.registry`, `use-overlay-layer`, `time-cursor.store`, `overlay-layers.store`, `events-ui.store`, `history-series.service`, `events.service`, `overlay-layer-host`.

## The Layers pill and sheet

One door for everything that changes what the Live view shows over the house: a **Layers pill** (`src/app/_shell/layers-pill.tsx`; bottom left level with the mode bar on the regular layout, bottom right above the bar on compact ones) with a count of what is on and, beside it, the short colour key of the layer that is on (a tap opens the sheet). It opens the **Layers sheet** (`layers-sheet.tsx`, lazy, mounted only while open; a right panel on the regular layout, a bottom or side sheet on compact ones, panel key `layers`) with three tabs:

- **Overlay** (`layers-overlay-tab.tsx`): one list, "Show on the house", **one layer at a time**: None, then Climate (the heat maps Temperature, Humidity, CO2, Light level, Noise, and the live Room temperature and Room humidity), People (live Presence, Presence sensors), Energy and utilities (live Power and Pipes, Circuits, Water and pipes, Network, Wi-Fi coverage) and Analysis (Overheating, Room climate, Heat leaks). The row that is on shows its full colour key and an **Options** disclosure (Strength, the layer's own `Controls`, the heat map's colour scheme). A heat map with no sensor is greyed and says why; a section with nothing to show hides itself.
- **Time** (`src/features/replay/presentation/time-tab.tsx`): Now, 24 hours, 7 days, 30 days, "Same time yesterday". A span opens the History bar over the scene (the sheet steps aside); Now closes it. The Y key and the palette row History still open the bar directly.
- **Events** (`events-tab.tsx`): the event feed with its scope, span and filters; tapping an event opens the bar at that moment (on a compact screen the sheet steps aside).

Three stores sit behind the one list: the heat map (`housey-heatmap`), the live layer (`housey-live-layer`) and the overlay layers (`housey-overlay-layers`). `src/features/live/application/use-layer-choice.ts` switches them as one (`chooseLayer(key)` turns exactly one on and the rest off, `useActiveLayerKeys()` says what is on, `cycleLayer()` is the L key) and `layer-choice.utils.ts` is the pure list (keys `heat:<metric>`, `live:<layer>`, `overlay:<id>`, the sections and which section a registered layer belongs to). The stores, their saved names and their repair of stale values did not change; the overlay store only gained `select(planId, id | null)`, which keeps every strength. A layer that is off mounts nothing: the pill subscribes to three small values, the sheet and its tabs do not exist until opened.

## Writing an overlay layer

```ts
registerOverlayLayer({
  id: 'room-climate',            // kebab-case, never renamed once shipped (it is saved)
  label: 'Room climate',
  hint: 'Temperature, humidity and more as a colour wash',
  icon: ThermometerIcon,
  group: 'analysis',             // 'analysis' | 'infrastructure' | 'people'
  tiers: { eco: 'static' },      // optional overrides of the default mode per tier; 'off' hides the layer there
  Scene: ClimateScene,           // react-three-fiber, mounted once per level
  useLegend, Controls, useAvailable, replayEntities, // all optional
});
```

Put it at module scope of your own `<name>-layer.tsx` and add one line to `src/app/_shell/overlay-layers.registry.ts`.

- **Groups.** `analysis` layers paint the floors with one colour story, only one is on at a time in the store (switching on a second one switches the first off). `infrastructure` (circuits, pipes, cables) and `people` can stack in the store, but the Layers sheet shows one layer at a time, so its choices turn the others off. The group decides the section of the sheet unless `layer-choice.utils.ts` names the id (Wi-Fi is under Energy and utilities, Heat leaks under Analysis).
- **Scene.** Receives `{ levelId, opacity, mode }`. The host mounts it inside that level's group, so `y = 0` is that floor. A layer that throws draws nothing; the rest of the scene is unaffected. No `getInjection` while rendering.
- **Mode.** `full` (Detailed, Ultra): animation allowed. `calm` (Balanced): slow or rare changes only. `static` (Eco, Light, and always with reduced motion): one still picture, redrawn only when data or the cursor changes, no `useFrame` loop. `useOverlayMode(def)` and the `mode` prop give the resolved value.
- **Legend.** `useLegend()` returns `{ title, unit?, ramp?, items?, note? }`; the Layers sheet draws it in full under the layer that is on, and the chip beside the Layers pill draws the short form (title, colour bar with its two ends or the first three swatches).
- **Controls.** A component shown in the Options disclosure under the layer's row while it is on (metric picker, comfort band, day slider), under the Strength slider.
- **Hooks.** `useOverlayLayer(id)` returns `{ active, opacity, mode, at }`.
- **Every write is yours to guard.** A layer that can act on the house (a "close valve" button) must go through the guarded device action path, which calls `assertLive` (see [replay.md](replay.md)); while a past moment is shown it refuses.

## The time cursor

`useTimeCursor` (`{ at, range, playing }`): `at` is `null` while live and the shown instant (ms) during a replay; `range` is what the open bar can reach. Only the replay store writes it. Two ways to draw the past:

1. Read the normal states (`useStore(s => s.states)`). While a past moment is shown the replay has swapped them for the past, for every entity the plan links, the people, and the entities layers ask for with `replayEntities` (added to the replay request, 120 in all).
2. Read history yourself with the series layer below and `readAt(series, at ?? Date.now())`.

## The history series layer

One request for any number of entities over any window: `loadSeries({ entities, from, to, points? })` or the hook `useHistorySeries(entities, from, to, { points, enabled })`. Cached 60 s in the browser, deduplicated, more than 40 keys split into several requests, a failure is never cached. `GET /api/ha/series?entities=a.b,c.d|attr&from=ms&to=ms&points=20..720` (server: 30 s cache per home and query, 40 keys, windows up to about 400 days).

A **key** is an entity id or `entity|attribute` (`climate.living|hvac_action`, `climate.living|current_temperature`). The answer per key:

- `numeric`: uniform time buckets (`stepMs` wide, `points` of them). `t` bucket centres, `v` the time weighted mean (a reading holds until the next one, so a sensor that reports hourly has a value in every bucket), `lo` and `hi` the lowest and highest reading in the bucket, `unit`, `gaps` (unavailable or unknown stretches, before the first record, older than what Home Assistant keeps), `source`.
- `state`: the changes (`t[i]`, `s[i]`: state `s[i]` from `t[i]` until `t[i+1]`).

`source` is plain: `history` (the recorder, every change), `statistics` (Home Assistant's long-term statistics, hourly or daily mean, min and max) or `mixed` (statistics for the part the recorder no longer has, then the recorder). **What exists for which range**: the recorder keeps about 10 days by default (`recorder: purge_keep_days`; yours may differ); older than that only numeric sensors with a `state_class` (temperature, humidity, power, energy...) have long-term statistics, hourly (daily beyond 60 days); lights, doors, switches and everything with words do not exist before the recorder's start. `resolutionLabel(series)` gives the sentence for the UI ("5 minute averages (older part from long-term statistics)").

Read side (`series.utils.ts`, pure): `valueAt(series, t)` (undefined in a gap; linear between buckets at most 1.5 steps apart, otherwise the earlier value held), `stateOf`, `readAt`, `aggregate(series, a, b)` (`mean`, `min`, `max`, `coverage`), `resampleSeries(series, from, to, bucketMs)` for hour-by-day matrices, `timeShare(stateSeries, a, b, on)` for "share of time occupied or heating".

## The event feed

`loadEvents({ entities, from, to })` over `GET /api/ha/logbook` (Home Assistant's logbook through its websocket `logbook/get_events`, read only, 30 s cache, up to 31 days, 40 entities a call, split automatically): lines `{ t, entity, state, by? }`, `by` being what Home Assistant says caused it ("Night heating schedule"). `toEvents(entries, info)` turns them into `TwinEvent { t, entity, kind, text, by?, state, prev? }`: kinds `open close motion still on off heat idle lock unlock home away play stop alert`, meaning chosen from the domain and device class ("Kitchen window opened", "Hall motion saw motion"); readings of sensors are series, not events, and `unavailable` and `unknown` are dropped. The logbook only has **state** changes: for "heating really on" use the series key `climate.x|hvac_action`.

The **Events** tab of the Layers sheet (also the palette row Events): a scope (whole house, a room, or one device by tapping a lane name), 24 hours / 7 days / 30 days (the logbook holds what the recorder holds), filter chips (doors and windows, motion and presence, appliances and lights, heating, alerts), one swimlane per device with a dot per event, and the list newest first. Tapping an event or a lane **jumps the time bar** there (`useReplay.getState().jumpTo(ms)`). What a room owns: the devices standing in it, its doors and windows (within 0.35 m of its edge), its presence sensors, the entities of its Home Assistant areas, and those of its alcoves (`event-scope.utils.ts`).

## The History bar additions

`replay` owns the bar (`src/features/replay`); this feature added to it: spans 24 h, 7 d and **30 d**, speeds 1, 10, 60, 360, **3600**x, previous and next **event** buttons (`step(dir)`), **Jump to** a date and time and **same time yesterday / last week** (`jumpTo(ms)`, `shift(ms)`: they open the bar, widen the span and wait for the load; false when older than 30 days), the **REPLAY 2026-12-01 03:12** banner, the note on what each span offers, people in the replay, and the writes of the time cursor. For 30 days the replay server asks the series gateway for long-term statistics of the sensors whose recorder history starts late (`replay-older.utils.ts`); a failure there leaves the recorder's own answer.

Replay is read only: every write path to Home Assistant starts with `assertLive()`; the Layers sheet, its tabs and the series and logbook routes never call a service.

## Quality tiers and Raspberry Pi

- The Layers sheet, the pill, legends, the bar and the Events tab are plain DOM, transform and opacity only.
- Eco and Light: layers get `mode: 'static'`; playback redraws once a second (the same with reduced motion); no layer loop is mounted by the host.
- Data is bounded everywhere: 40 keys, 720 buckets, 1,500 changes per state series, 3,000 logbook lines (newest kept), 200 events listed.
- The sheet (and with it the Events tab) and the layer scenes are lazy: the bar, the sheet and the series code load when first opened or enabled.

## What the owner needs

- The recorder (`recorder:` integration, on by default) for any history; its retention decides how far back lights, doors and other changes go.
- Long-term statistics (automatic for sensors with a `state_class`) for numbers older than the recorder keeps.
- The logbook integration (`logbook:`, part of `default_config`) for the Events tab.
- A Home Assistant long-lived token that can read history, the logbook and statistics (the same one Doshy already uses).

## Behaviour that is easy to break

- Layer ids are saved in `housey-overlay-layers`: never rename one. The persisted shape is `{ byPlan: { [planId]: { on: string[], opacity: Record<string, number> } } }`, checked and bounded at load.
- One analysis layer at a time in the store (`toggle` in `overlay-layers.store.ts`); the Layers sheet goes further and shows one layer of any kind at a time (`chooseLayer`, `select` in the store).
- The cursor is written only by `replay.store`; a layer must not write it.
- `jumpTo` widens the span and never narrows it, so what was on the bar stays reachable.
- A series bucket with no data is omitted, never zero: a chart must break the line at `gaps`.

## Tests (`test/features/time-machine`, `test/features/replay`)

Series maths and shaping (step function buckets, gaps, statistics merge, a perf check on 40 entities of 30 days), the two query parsers, the gateways on a fake Home Assistant (stubbed fetch, a fake websocket, a fake clock), the use cases, the browser repositories on a stubbed `fetch`, the client services on a fake repository, event meaning, scope, registry and the persisted choices, the replay store (jump, step, shift, the cursor, calm ticks) and the 30 day statistics merge.
