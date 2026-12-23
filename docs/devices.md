# Devices

Home Assistant devices as plan items: the device cards, the entity browser and pickers, the media and Plex panels, the camera card, the room device sheet, the item drawing in the 3D scene (live state, motion, pulse), the "everything" export and import, and the browser and server sides of the `/api/ha` routes that read and change entities. Layout and rules: [architecture.md](architecture.md).

## Layers (`src/features/devices`)

| Layer | What is there |
|---|---|
| `domain/` | `ha-state.model.ts` (`HAState`, `ServiceCall`, `TOGGLEABLE`, `isActive`, `isOpenState`, `domainOf`), pure logic (`*.utils.ts`: entity ranking, sensors, running appliances, media, plex, room devices, device actions, camera limiter, attribute checks), models for what crosses features (`item-frame.model.ts`, `item-live.model.ts`, `camera-snapshot.model.ts`, `everything.model.ts`), every interface, `devices.types.ts`, `devices.module.ts` (browser) and `devices.server.module.ts` (server) |
| `data/` | browser: `ha-states.http.repository.ts`, `camera.http.repository.ts`, `recent-entities.local.repository.ts`, `everything.http.repository.ts`; server: `ha-states.gateway.ts`, `ha-areas.gateway.ts` and the use cases `ha-states`, `ha-areas`, `camera`, `media-artwork` |
| `application/` | `device-actions.service.ts`, `media-ui.store.ts`, `item-focus.store.ts`, `use-item-live.ts`, `use-item-frame.ts`, `use-camera-snapshot.ts`, `use-plex-commands.ts` |
| `presentation/` | the cards, browser, pickers, panels and the 3D item parts, with their css |

`src/app/_shell/mode-bar.tsx`, `tools-sheet.tsx` and `item-mesh.tsx` stay in the shell: they compose many features (the Tools sheet opens panels of a dozen of them, the mesh dispatches over every kind of item).

## Dependency injection (`DEVICES_TYPES`)

| Symbol | Interface | Side | Implementation |
|---|---|---|---|
| `StatesRepository` | `IHaStatesRepository` (`fetchStates`, `toggleEntity`, `callService`) | browser | `HaStatesHttpRepository` |
| `ActionsService` | `IDeviceActionsService` (`runService`, `patchState`) | browser | `DeviceActionsService` |
| `CameraRepository` | `ICameraRepository` | browser | `CameraHttpRepository` |
| `CameraSnapshotsService` | `ICameraSnapshotsService` (`useSnapshot`, a hook) | browser | `createCameraSnapshotsService` |
| `RecentEntitiesRepository` | `IRecentEntitiesRepository` | browser | `RecentEntitiesLocalRepository` |
| `MediaUiService` | `IMediaUiService` (`show`, `useOpen`) | browser | `mediaUiService` |
| `EverythingRepository` | `IEverythingRepository` | browser | `EverythingHttpRepository` |
| `StatesGateway` | `IHaStatesGateway` (`snapshot`, `shared`, `forget`) | server | `HaStatesGateway` |
| `AreasGateway` | `IHaAreasGateway` | server | `HaAreasGateway` |
| `StatesUseCase`, `AreasUseCase`, `CameraUseCase`, `MediaArtworkUseCase` | `IHaStatesUseCase`, `IHaAreasUseCase`, `ICameraUseCase`, `IMediaArtworkUseCase` | server | the classes of the same name in `data/` |

A hook service (`useSnapshot`, `useOpen`) is a plain object, not a class: the rules of hooks refuse a hook inside a class method.

## Routes

URLs and replies did not change. Each route resolves a use case from the server container and shapes the reply.

| Route | Use case | Notes |
|---|---|---|
| `GET /api/ha/states` | `StatesUseCase.list` | ETag and 304, shaped list kept 1 s ([server.md](server.md)) |
| `POST /api/ha/toggle` | `StatesUseCase.toggle` | `{ entity_id }` of a `TOGGLEABLE` domain, 400 otherwise |
| `POST /api/ha/service` | `StatesUseCase.service` | allowlist and limits in `src/core/services/home-assistant/ha-service-call.utils.ts` |
| `GET /api/ha/areas` | `AreasUseCase.areas` | one template render per home, kept 60 s |
| `GET /api/ha/camera` | `CameraUseCase.still` | private headers, rate limited, 304 on an unchanged still |
| `GET /api/ha/media-image` | `MediaArtworkUseCase.artwork` | only Home Assistant's own proxy paths are followed |

`POST /api/ha/service`, `/toggle`, `/scene` and `/assist` forget the cached list through `IHaStatesGateway.forget()`, and the guest states route reads the same copy through `IHaStatesGateway.shared()`.

## What other features use

- Pure and typed, import freely: `ha-state.model` (`HAState`, `ServiceCall`, `isActive`, `isOpenState`, `domainOf`), `media-image-url.utils` (`mediaImageUrl`), `service-actions.utils` (`DEVICE_EVENT`, `CURTAIN_EVENT`, `deviceTarget`, `ServiceData`), `device-action.utils`, `entity-suggest.utils`, `media.utils`, `plex.utils`, `running.utils`, `sensors.utils`, `security-look.utils`, `room-devices.utils`, `item-frame.model` (`Fx`, `ItemFrame`, `ItemMotion`), `item-live.model` (`ItemLive`).
- Through DI (`getInjection` from `@/core/di/container`): `IHaStatesRepository`, `IDeviceActionsService`, `ICameraSnapshotsService`, `IMediaUiService`, `IEverythingRepository`; on the server `IHaStatesGateway`.
- Shared kernel for presentation: `presentation/device-glyph.tsx` (allowlisted in `scripts/arch/eslint-plugin.mjs`); the same icon choice on cards, markers, room rows and the mobile cards.
- Health readings (steps, heart rate, sleep ... found by name, see [health.md](health.md)): `stateText` in `domain/entity-suggest.utils.ts` and the palette rows of `application/devices-commands.utils.ts` print "health data" instead of their value (`isHealthEntity`), and `person.*` states carry `device_trackers` so the Health panel can follow a person's phone.
- Composed in the shell: the media panel is laid over the mobile viewer by `src/app/_shell/mobile-viewer.tsx` (`presentation/media-host.tsx`).

## What an entity is: a light, a fan, a heater, a plug or a switch

Home Assistant lists a two gang wall switch as two `switch.*` entities (a bathroom's "Fan" and "Light"), and fans are often plain switches named Fan, Extractor or Ventilation (there may be no `fan.*` at all). So "is this a light?" is answered in ONE place, `classifyEntity` (`domain/entity-class.utils.ts`, words in `domain/entity-class-words.constants.ts`), and everything that counts, draws or switches "the lights" asks it: the room chips and the glance strip count (`lightOf`, `roomLightEntities`, `roomSummary` in `src/features/plans/domain/rooms.utils.ts`), the room device list, the 3D marker icon and glow (`emitsLight`, `src/features/scene3d/domain/point-shadow.utils.ts`, `item-mesh.tsx`), scenes and typed commands (`sceneDevices`: a light is `light`, a fan is `fan`), the palette groups and Twin health.

| Entity | Is | By |
|---|---|---|
| `light.*` | light | domain |
| `fan.*` | fan | domain |
| `switch.*`, `input_boolean.*` whose friendly name (else id, else icon) says fan: fan, extractor, exhaust, ventilation or ventilator, vent, hood, aerator, and in other languages ventilatie, Lüfter, Abluft, ventilateur, extracteur, ventilador, extractor, ventola, estrattore | fan, even when its plan piece is a light fixture | name, id or icon |
| same, saying heater, radiator, boiler, heizung, chauffage and the like | heater | name, id or icon |
| same, saying plug, socket, outlet, steckdose, priza and the like (or device class `outlet`) | smart plug: a light only when its plan piece is a light fixture | name, device class |
| same, saying light, lamp, bulb, licht, lumina and the like, or driving a plan piece that has a light of its own (`Def.light`) | light | name, id, icon or fixture |
| any other switch | plain switch | none |

Rules, in order. The first text that names a family decides: the friendly name, then the id, then the icon. A text that names a fan and a light ("Fan light") is a light. A smart plug is a light only on a light fixture. Then a plug device class, then a light fixture as the piece. Else a plain switch. The name always wins over the piece: that is the point, a switch named Fan drawn as a ceiling light is a fan. `why` is the sentence for the UI ("Named Fan, so it counts as a fan, not a light.").

Limits. Words are matched in English, Romanian, German, French, Spanish and Italian; another language falls back to the piece. A name that only mentions a word ("Fan coil unit", "Fan speed") may be taken for what it names. A switch with no name, id or icon words on a plain marker is still counted as a light (the sensor marker has a light of its own: unchanged from before). Add a language by adding rows to the table; `test/features/devices/domain/entity-class.utils.test.ts` checks every row.

A fan that the plan draws as a light fixture is a Twin health finding with one tap fixes (`docs/twin-sync.md`), and the piece for a fan switch is `ap_extractor_fan` (`docs/catalog.md`).

## Room fans

`Room.fans` (`src/features/plans/domain/plan.model.ts`) holds up to six entity ids (`fan.*`, `switch.*` or `input_boolean.*`) the owner assigns to a room, like its temperature sensor. It is the way to give a room a fan that is a wall switch gang with no plan piece. Everything asks `roomFans(plan, room, states)` (`src/features/plans/domain/room-fans.utils.ts`): the fans set on the room and its alcoves first, then the fan pieces standing in it (by name, id or piece), each once.

- The device list (`deviceRows`, `zoneDeviceRows`) has one Switches row per explicit room fan that no piece already lists (`itemId` `fan:<entity>`, `roomFan: true`; the value reads `On, 60%` when a `fan.*` reports a speed). A piece row on a room fan gets `roomFan: true` too. Such a row has no item to point at in 3D: showing it is a no-op.
- Typed and spoken commands (`sceneDevices`): a `roomFan` row is always a fan, whatever its name says, so "turn on the bathroom fan", "turn off all fans" and "is the bathroom fan on?" work, and "turn off the lights" leaves it alone.
- The command palette has one row per room with fans (`roomFanCommands`, `src/features/plans/application/room-fan-commands.utils.ts`): "Switch the Bathroom fan on" or "off".
- One tap toggles `fanTargets(ids, states)`: the fans that are on when any is, else every fan that answers; never one that is unavailable. It goes through `toggleMany`, the guarded optimistic path.
- The fan button (`RoomFanButton`, `src/features/plans/presentation/room-fan-button.tsx`, state from `useRoomFan` in `src/features/plans/application/use-room-fan.ts`) shows in Live on the room chip in the scene (between the name and the device list button), in the rooms rail row of the room, and in the Room bar (with the state in words). It is brass while a fan is on, named "Bathroom fan, on. Switch off." with `aria-pressed`, and the glyph turns only from the Medium tier up and never with reduced motion. A room with several fans opens a list of them (one switch each) on a long press, a right click or Shift and click on the chip and the Room bar. It is disabled during a history replay (and on a guest page) and for a fan that is unavailable. Editing views leave switching to Live.

## Link progress

`linkProgress` (`domain/link-progress.utils.ts`) counts the controllable devices (the `PLACEABLE_DOMAINS` of `ha-areas.utils.ts`) present in the live states and how many some plan item links through `item.entity`. The unlinked ones are ordered by room (plan order), then entity id, so "next" is stable. `LinkProgressChip` shows "N of M devices linked" with a progress bar (a button that calls `onJump(next)`), "All M devices linked" when done, and nothing when there are no devices. It reads the stores itself, so it works outside the entity browser. In the browser, a jump clears the search and filters, opens the group, scrolls to the row and highlights it until the search changes (the row is not armed: arming hides Place and Link). The browser also does this when it opens with a query that is exactly one entity id. The "Map N devices to rooms" button hides when nothing is left to map.

## Rack equipment and door contacts

A piece of rack equipment ([rack-manager.md](rack-manager.md)) is a normal plan item that is linked from the Rack panel, not from the 3D scene:

- **`Item.entities`**: up to 12 extra entities next to the primary `Item.entity` (`MAX_GEAR_ENTITIES`, bounded and de-duplicated by `cleanEntities` when a plan loads). `Item.rack.door`, `rearDoor` and the interior light entity of a rack are the rack's own links.
- **What counts as linked**: `entitiesOfItem` (`racks/domain/rack-consumers.utils.ts`) is the primary entity, the extras, both door contacts and the light entity. `devicePlacements` (`ha-areas.utils.ts`) and `linkProgress` read it, so a device that sits in a rack or a contact that sits on a rack door is not offered as "not on the plan" and counts in "N of M devices linked". Mounted items have no map marker or pin of their own.
- **Roles** (`racks/domain/rack-readout.utils.ts`, words in `rack-role-words.constants.ts`): each extra is read by what it IS (unit, device class, then name words): power, temperature, CPU, memory, disk, uptime, port, PoE, fan, battery, runtime, load, traffic. A device row in the elevation shows the status LED of the primary entity and at most three chips chosen by the kind's role order; the same readings drive the LEDs and the totals of the rack header (watts, hottest sensor), marked as estimated when they come from the catalog's declared figures.
- **A `switch` primary is switched only through the guarded path**: the inspector's Power button calls the plans store's `toggle` (`toggleMany`: it does nothing during a replay or on a guest page, shows the new state at once and asks Home Assistant through `toggleEntity`) and turning OFF asks first ("Turn off X? Anything on it stops."). The panel itself never calls a service.

## Behaviour that is easy to break

- `fetchStates` hands back the very same array while the server answers 304, so memoised readers of one entity see no change. The ETag belongs to the home it came from: after a plan switch another home's validator is never sent.
- `toggleEntity` and `callService` throw before any request leaves while a history replay shows or on a guest page (`assertLive`).
- `runService` never rejects: it answers the error sentence (or null) and asks the store to refresh the states 600 ms later.
- The recent entities of the entity picker live in `localStorage` under `housey-recent-entities` (newest first, six).

## Tests

`test/features/devices/**`: pure logic (`domain/`), repositories on a stubbed `fetch` or `localStorage`, gateways and use cases on `FakeHomeAssistantService`, `device-actions.service` and `media-ui.store` on `FakeHaStatesRepository` and `FakeDeviceActionsService`. Fakes and the `makeHaState` fixture sit beside them.
