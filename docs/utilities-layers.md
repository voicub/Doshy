# Utilities layers: circuits, water, network and Wi-Fi

Four layers in the Live view (Layers pill: sections "Energy and utilities" and "Analysis") that map the infrastructure behind the walls, plus two plan tools to draw it. Code: `src/features/utilities-layers`; the pipes themselves, the leak trace and the valve dialog stay in [utilities.md](utilities.md) (`src/features/utilities`). The layer registry is [time-machine.md](time-machine.md).

All of it is a drawn model. It says which breaker probably feeds a socket and where Wi-Fi is probably weak. It does not replace a wiring diagram or a site survey.

## Layers

| Layer | Group | Shows | Needs |
|---|---|---|---|
| Circuits | hidden | thin lines from the fuse box to what each breaker feeds, coloured by circuit or by load; circuit map in the panel | an Electrical fuse box on the plan (Lighting and devices) |
| Water and pipes | hidden | the drawn pipes, a ring on each valve (green open, red closed, grey unknown), leak sensors (red when wet), the leak drill-down | pipes, valves or a moisture sensor on the plan |
| Network | hidden | routers, switches and access points coloured online, offline or unknown, and the cables between them; clients per access point | at least one network piece |
| Wi-Fi coverage | analysis (one at a time with the heat and comfort layers) | estimated signal strength on the floors, dead zones | at least one router, mesh node or access point |

Eco and Light draw one still picture per change at every layer (no loops at any tier). Replay shows the past state of linked entities for free (the time bar swaps the states); circuit power sensors are added to the replay entities.

## Circuits

1. Place an Electrical fuse box (catalog: Lighting and devices). Sockets and switches are the new kinds **Wall socket** and **Wall light switch** (`ut_socket`, `ut_switch`, same category).
2. Plan mode, Tools sheet (Edit group) tool **Circuits**. Add a circuit, name it, set the breaker rating (default 16 A) and, if you have an energy monitor, its power sensor.
3. Tap an item to put it on the circuit (tap again to take it off), tap an empty floor for the whole room, or drag a rectangle for everything inside (one undo step). An item and a room are on one circuit at most; assigning moves them.
4. The furniture inspector has a **Circuit** field for any powered piece and says "Fed by Kitchen sockets (16 A) through Kitchen" when the room feeds it.
5. The Options of the Circuits layer (Layers sheet) list every circuit with items, live load against the rating (green under 80%, amber up to the rating, red above: "Above the breaker rating"), the total over measured circuits (it says how many have no sensor, so the total is never passed off as the whole house), the powered pieces that have no breaker yet, and **Add circuits from these sensors** when Home Assistant has power sensors named like breakers (circuit, breaker, channel, fuse, MCB, phase). You confirm before anything is added.

Load needs a power sensor in W or kW per circuit. Without one a circuit shows "No power sensor" and keeps its own colour. The line geometry is up, along the ceiling, down: a schematic of what is fed, not where the cable runs.

Assumption knob: `MAINS_VOLTS` (230) in `src/features/utilities-layers/domain/infra.model.ts` turns amps into watts; use 120 for North America. `HIGH_SHARE` (0.8) is the amber mark.

## Water

Pipes, valves, the trace and the guarded close are unchanged ([utilities.md](utilities.md)); the layer adds the overview:

- Every valve with its state and room, and the fixtures it stops (sink, WC, shower, bath, washer, dishwasher, boiler; worked out with the same trace, so only as good as the drawn pipes). Fixtures no drawn pipe reaches are listed.
- Leak sensors (a `binary_sensor` with device class moisture). Tap one: the pipe path from the sensor to the supply lights up in the 3D view, and the panel says which valve stops it and what else stops with it. **Review shut-off...** opens the existing dialog; only its explicit confirm sends a command, never during replay or on a guest link. The panel itself calls no service.
- Pipe length per kind.

The pipes are the existing `plan.utilities` (kind, diameter `width`, height `h`, level); no second pipe field was added.

## Network

- New kinds: **Network switch** (`ut_net_switch`) and **Ceiling Wi-Fi access point** (`ut_wifi_ap`); existing: `ap_router`, `ap_router_mesh`, `lv_network_cabinet`.
- Link a piece to a Home Assistant entity in the Home Assistant view: a `device_tracker` (home), a connectivity or ping `binary_sensor` (on), a `switch`, or any sensor that reports a value counts as online; unavailable is "unknown", never "offline".
- Inspector (Network): transmit power (default 20 dBm; typical 17 to 23) and cables. A cable joins two network pieces (one per pair), shown in the layer.
- Clients per access point: device trackers that carry `ap_mac` (UniFi, OpenWrt style) matched to the access point entity's `mac`, or `connected_to` matched to its name. Integrations that expose neither give no list and the panel says so. These three attributes (`mac`, `ap_mac`, `connected_to`) are now passed through by the state route (`src/features/devices/domain/ha-attributes.utils.ts`).

## Wi-Fi model

`RSSI = tx - PL0(band) - 10 n log10(d) - k * walls - floors + offset` (`wifi-model.utils.ts`).

- `PL0`: free-space loss at 1 m (40.2 dB at 2.4 GHz, 46.8 at 5, 48 at 6). `d` is the 3D distance from the antenna (item elevation plus height) to a phone held at 1 m.
- Walls: each wall the straight line crosses costs a material figure per band (plaster and wood 3/4/5 dB, brick 6/8/10, stone 10/14/17, concrete 12/16/19, glass 2/3/4, hedge and fences 1 to 2). An opening on the line replaces the wall (door 3/4/5, window 2/3/4). The table is in `WALL_DB`.
- Floors: 13/17/19 dB per slab between levels. Only the walls of the receiving level count.
- Defaults `n = 2.2`, `k = 1`, `offset = 0`. Ignored: furniture, people, reflections, antenna patterns, wall thickness, the second wall of a thick wall drawn as two.
- Quality bands: excellent at -55 dBm or better, good to -65, fair to -72, weak to -80, dead below. A room is a **dead zone** when more than a quarter of its floor is under -72.
- Grid: cells by graphics detail (600, 1500 or 3600 cells per level, never finer than 25 cm), only inside rooms, one textured plane per level. Computed once per plan edit, cached.

### Signal survey

Plan mode, Tools sheet (Edit group) tool **Wi-Fi survey**: stand somewhere, tap that spot on the plan, type the dBm your phone shows (a negative number), **Add reading here**. Tap a reading to select and remove it. With three or more readings on a band the model refits `offset`, `n` and `k` for that band by ridge regression pulled towards the defaults (two readings move almost nothing; the fit is bounded: offset within 20 dB, `n` 1.5 to 5, `k` 0.2 to 3). The Wi-Fi panel shows "typical error 9 dB before, 3 dB after". A reading is matched to the access point the model predicts strongest there.

Browsers cannot read the signal strength of the device's own Wi-Fi, so the number is typed by hand.

## Where it is stored

`plan.infra` (optional, bounded, sanitised on every load by `withInfra`): `circuits` (up to 64, each up to 300 items and 300 rooms), `network.links` (up to 100 cables), `network.survey` (up to 300 readings). Per-access-point transmit power is `item.params.txDbm`. Saved plans without it load unchanged; the field travels in `.housey` plan files and database backups with the rest of the plan, and is never in a guest link. No new table, no migration. Layer on/off and strength are the Layers panel's per-plan setting.

## For contributors

- Domain (pure): `circuits.utils.ts` (edits, queries), `circuits-load.utils.ts` (load, suggestions), `circuits-route.utils.ts`, `network.utils.ts`, `wifi-model.utils.ts`, `wifi-grid.utils.ts`, `wifi-survey.utils.ts`, `water-layer.utils.ts`, `infra.utils.ts` (sanitiser).
- Application: `infra-ui.store.ts` (selection, not persisted), `wifi-view.utils.ts` (cached grid, report and fit).
- Presentation: the four 3D scenes (`circuit-lines`, `water-markers`, `network-lines`, `wifi-wash`), the panels, the two plan tools and `infra-layers.tsx`, which registers the layers.
- Every plan edit is one `editPlan` call, so one undo step.
- Tests: `test/features/utilities-layers/domain/`, including the save, load, plan file and guest round trip and a perf test (a 24 x 20 m house, 60 walls, 4 access points: grid and report in about 100 ms).

## Not verified

- Real Home Assistant data: the circuit suggestions, the client lists, the online states and the valve states are covered by fixtures only.
- The accuracy of the Wi-Fi model against a real house, and of the wall table against real materials.
- On a Raspberry Pi 7 inch screen or a phone.
