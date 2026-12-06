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
- Composed in the shell: the media panel is laid over the mobile viewer by `src/app/_shell/mobile-viewer.tsx` (`presentation/media-host.tsx`).

## Link progress

`linkProgress` (`domain/link-progress.utils.ts`) counts the controllable devices (the `PLACEABLE_DOMAINS` of `ha-areas.utils.ts`) present in the live states and how many some plan item links through `item.entity`. The unlinked ones are ordered by room (plan order), then entity id, so "next" is stable. `LinkProgressChip` shows "N of M devices linked" with a progress bar (a button that calls `onJump(next)`), "All M devices linked" when done, and nothing when there are no devices. It reads the stores itself, so it works outside the entity browser. In the browser, a jump clears the search and filters, opens the group, scrolls to the row and highlights it until the search changes (the row is not armed: arming hides Place and Link). The browser also does this when it opens with a query that is exactly one entity id. The "Map N devices to rooms" button hides when nothing is left to map.

## Behaviour that is easy to break

- `fetchStates` hands back the very same array while the server answers 304, so memoised readers of one entity see no change. The ETag belongs to the home it came from: after a plan switch another home's validator is never sent.
- `toggleEntity` and `callService` throw before any request leaves while a history replay shows or on a guest page (`assertLive`).
- `runService` never rejects: it answers the error sentence (or null) and asks the store to refresh the states 600 ms later.
- The recent entities of the entity picker live in `localStorage` under `housey-recent-entities` (newest first, six).

## Tests

`test/features/devices/**`: pure logic (`domain/`), repositories on a stubbed `fetch` or `localStorage`, gateways and use cases on `FakeHomeAssistantService`, `device-actions.service` and `media-ui.store` on `FakeHaStatesRepository` and `FakeDeviceActionsService`. Fakes and the `makeHaState` fixture sit beside them.
