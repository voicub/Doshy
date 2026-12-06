# History replay

The History bar (key `Y`, the Time tab of the Layers sheet, the command palette) replays the last 24 hours, 7 days or 30 days on the model with every control switched off. What the user sees is in [insights.md](insights.md#history-replay); this page is the code and the safety rule.

## Layers (`src/features/replay`)

| layer | files |
|---|---|
| `domain/` | `timeline.utils` (the wire format, `parseReplay`, `createReplayer`, `replayEntities`, ticks, `advance`, `eventTimes`, `adjacentTime`, `spanFor`, the banner and datetime-local formats), `replay-older.utils` (30 days: statistics buckets in front of a late track), `replay-history.utils` (the server side: query check, Home Assistant history paths, shaping and caps), `replay-gate.utils` (the one read-only switch), `replay-state.service.interface` (`IReplayState`), the history interfaces, `replay.types.ts`, `replay.module.ts`, `replay.server.module.ts` |
| `data/` | `replay-history.http.repository` (browser), `replay-history.gateway` and `replay-history.usecase` (server) |
| `application/` | `replay.store` (`useReplay`, `toggleReplay`, the swap of `states`, `jumpTo`, `step`, `shift`, the writes of the time cursor), `replay-state.service` (the gate as an `IReplayState`), `use-replay-effects` (the hotkey and the ties to the dashboard) |
| `presentation/` | `timeline` (the bar and the top strip), `timeline-track`, `timeline-jump` (event arrows, jump to a time, same time yesterday or last week) |

## The read-only gate (hot spot)

`replay-gate.utils` holds the switch: `isReplaying`, `setReplaying`, `assertLive`, `rememberPoll`, `takeLatestPoll`. `assertLive()` throws `GUEST_OFF` on the guest page and `REPLAY_OFF` ("Replay mode: controls are off") while a replay shows; every call that would write to Home Assistant starts with it (`toggleEntity`, `callService`, the map, scenes, assist, automations, utilities). The states poll never touches the screen while replaying: it parks its newest list with `rememberPoll`, and `goLive` puts it back (merged) with `takeLatestPoll`.

The time cursor (`useTimeCursor` in [time-machine.md](time-machine.md)) is written by the one subscription at the bottom of `replay.store`; overlay layers read it. Other features read the mode through the `IReplayState` contract (`REPLAY_TYPES.State`, the gate as a service) or, on a hot path (the poll in `plans.store`), import the pure functions of `replay-gate.utils` directly: both are the same switch. Nothing else may set it: only `replay.store` and the arrival preview.

## Dependency injection (`REPLAY_TYPES`)

| symbol | interface | where |
|---|---|---|
| `State` | `IReplayState` | browser, `ReplayModule` (constant) |
| `HistoryRepository` | `IReplayHistoryRepository` (`load(entities, hours, signal): Promise<Timeline>`) | browser, `ReplayModule` |
| `HistoryGateway` | `IReplayHistoryGateway` | server, `ReplayServerModule` |
| `HistoryUseCase` | `IReplayHistoryUseCase` | server, `ReplayServerModule` |

`GET /api/ha/history/replay` is a thin shell over `ReplayHistoryUseCase.replay`: `parseReplayQuery` (400 with its sentence), the home of the request, then `ReplayHistoryGateway.load`: one Home Assistant query with attributes and one without, shaped into the compact wire format, kept 2 minutes per home, entity list and span. For 30 days the gateway also asks the time machine's `ISeriesGateway` (optional binding) for long-term statistics of the sensors whose recorder history starts late. Read only; nothing is saved.

## What other features use

- `replay-gate.utils` and `IReplayState` (above), `timeline.utils` (the anomaly and routine finders parse the same wire format), `replay.store` (`useReplay`, `toggleReplay`: the Layers sheet's Time tab, the palette, the valve dialog; allowlisted shared kernel).

## Behaviour that is easy to break

- `assertLive` semantics, the two sentences, and that leaving a replay reopens the gate and refreshes the states.
- A tick never counts more than 1000 ms of real time, so a sleeping tab does not jump ahead; the timer only runs while playing.
- Another home on screen closes the replay and drops the saved live map of the old home.
- The numbers are thinned to one reading a minute (five for 7 days, thirty for 30 days), at most 1,500 changes per entity and 40,000 in all (the statistics merge counts against the same limits).
- Eco, Light and reduced motion tick once a second (`tickMs`), the others four times a second.

## Tests (`test/features/replay`)

The gate, the timeline maths and the server shaping (domain), the HTTP repository on a stubbed `fetch`, the gateway on a fake Home Assistant with a clock, the use case, the modules, and the store on fakes (`replay-history.repository.fake.ts`, `replay-state.service.fake.ts`, `timeline.fixture.ts`) with fake timers.
