# Live

The Live view of the 3D home: the live layers over the rooms (heat, humidity, presence, power, pipes), the heat map on the floors, the live bar and telemetry bar, the statistics panel and the read-only history API that feeds the statistics, the sparklines and the mobile graph. What the user sees is described in [insights.md](insights.md) (heat map), [live-life.md](live-life.md) and [small-screens.md](small-screens.md); this page is the code.

## Layers (`src/features/live`)

| layer | files |
|---|---|
| `domain/` | `live.utils` (room and house figures from the states: `roomLive`, `houseLive`, comfort bands, `stabilize`, `pushSample`), `stats.utils` (series, resampling, formatting, ticks), `stats-spec.utils` (what the statistics panel asks for), `heatmap.utils`, `heatmap-field.utils`, `heatmap-palette.utils` (the heat map maths and colour ramps), `history-query.utils` (the checked query of `/api/ha/history`), the interfaces and `live.types.ts`, `live.module.ts`, `live.server.module.ts` |
| `data/` | `history.http.repository` (browser), `history.gateway` and `history.usecase` (server) |
| `application/` | `live.store` (the room and house figures and the 5 minute ring buffers, fed by the app's states poll), `use-house-day` (today's kWh and the 24 h peak), `live-layer.store` and `heatmap.store` (the persisted choices), `use-layer-choice` and `layer-choice.utils` (the three layer stores switched as one: `chooseLayer`, `useActiveLayerKeys`, `cycleLayer`; the sections of the Layers sheet), `use-stats-data` |
| `presentation/` | `live-layers` and `heat-map` (3D, drawn by the scene), `heat-legend-body` (the heat map's key, short and full, and its colour choice, drawn by the Layers pill and sheet), `stats-panel` with `stats/`, `status-chips` (open doors and windows, climate), `live-bar-parts`, `live-number` |

The live bar (`src/app/_shell/live-bar.tsx`) and the glance strip (`src/app/_shell/glance-strip.tsx`) and the Scene popover (`src/app/_shell/scene-popover.tsx`) are composition components in the shell: they place pieces of live, presence (the people row), devices (laundry), appliances (pressure), sky, weather, vegetation, calendar and alerts, so they sit where features meet.

## Dependency injection (`LIVE_TYPES`)

| symbol | interface | where |
|---|---|---|
| `HistoryRepository` | `IHistoryRepository` (`fetchHistory(entities, hours, { points, attrs, signal })`) | browser, `LiveModule` |
| `HistoryGateway` | `IHistoryGateway` | server, `LiveServerModule` |
| `HistoryUseCase` | `IHistoryUseCase` | server, `LiveServerModule` |

`GET /api/ha/history` is a thin shell over `HistoryUseCase.history`: it parses the query with `parseHistoryQuery` (400 with the same sentences as before), resolves the home of the request and asks `HistoryGateway.load`, which queries Home Assistant, shapes the answer with `parseHistory` and keeps it 30 s per home and query. A Home Assistant failure answers with the plain reply of `IHomeAssistantService.failure`.

The store, the poll and the per frame code are plain functions and zustand stores with no DI indirection; only the history request goes through the interface.

## What other features use

- Pure, import freely: `stats.utils` (`Series`, `isNumeric`, `MIN`, `HOUR`, formatting), `live.utils` (`RoomLive`, `HouseLive`, `Line`, `stabilize`, `initials`, ...), `heatmap.utils`.
- Through DI: `IHistoryRepository` (the mobile graph and presence history, the item power history, sparklines, the pressure history, the energy day, the statistics).
- Shared kernel (allowlisted in `scripts/arch/eslint-plugin.mjs`): `application/live.store` (`useLiveRooms`, `useHouseLive`, `useLiveHistory`), `application/live-layer.store` (`useLiveLayer`), `presentation/heat-map` and `presentation/live-layers` (the 3D levels draw them), `presentation/live.css`.
- The live sky inputs (`readInputs`, `SkyPins`) are in `src/features/sky/domain/live-sky.utils.ts`; the energy flow maths in `src/features/energy/domain/flows.utils.ts`.

## Behaviour that is easy to break

- A `live.store` sample is added at every poll, also when nothing changed, but never closer than 2 s to the previous one; 100 samples are kept (5 minutes at the 3 s poll). A sensor that drops out keeps its buffer.
- `stabilize` keeps the previous object for everything unchanged, so selectors only fire on real changes. Alcoves share the figures of their parent room.
- Another home on screen empties the store (`onHomeChange`).
- The persisted names `housey-live-layer` and `housey-heatmap` (global settings) and their repair of stale values never change.
- The history route limits (24 entities, 6 attrs, 1 to 720 hours, 20 to 500 points) and its sentences are part of the contract.

## Tests (`test/features/live`)

Domain tests of the maths (live, stats, heat map, spec), the history repository on a stubbed `fetch`, the gateway on a fake Home Assistant, the use case on fake gateway and Home Assistant (`history.gateway.fake.ts`, `history.repository.fake.ts`), the modules, and the stores (`live.store`, `live-layer.store`, `heatmap.store`) with the database storage stubbed (`stub-storage.harness.ts`).

## Read from outside

Live reads, from other areas: `@/features/devices/application/ha-areas.store` (the area store), `@/core/components/ui/sparkline` (the drawing; the `useSeries` hook that feeds it is `@/features/live/application/use-series`), `@/features/devices/domain/states-merge.utils` and `@/core/hooks/use-report-inset`.
