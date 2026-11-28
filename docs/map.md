# Map: Home Assistant zones and people

A full-screen map of your Home Assistant **zones** (circles with their true radius) and **people** (live position), where UI-created zones and all people can be edited. This page covers the server side: the API, the safety rules and the limits. The map screen itself is described by the UI notes below it, if present.

## API (all per home: send `X-Doshy-Home` like every other `/api/ha/*` route)

| Route | Body | Reply |
|---|---|---|
| `GET /api/ha/zones` | | `{ zones: ZoneRow[], editError? }` |
| `POST /api/ha/zones` | `{ name, latitude, longitude, radius, passive?, icon? }` | `{ zone }` |
| `PUT /api/ha/zones` | `{ zoneId, name?, latitude?, longitude?, radius?, passive?, icon? }` (only given fields change) | `{ zone }` |
| `DELETE /api/ha/zones` | `{ zoneId, confirm: true }` | `{ ok: true }` |
| `GET /api/ha/persons` | | `{ persons: PersonRow[], trackers: {entityId,name}[], editError? }` |
| `POST /api/ha/persons` | `{ name, deviceTrackers }` | `{ person }` |
| `PUT /api/ha/persons` | `{ personId, name?, deviceTrackers? }` | `{ person }` |
| `DELETE /api/ha/persons` | `{ personId, confirm: true }` | `{ ok: true }` |
| `GET /api/site/tile/{z}/{x}/{y}?layer=streets\|satellite` | | the tile (satellite is the default) |

Row types and every validation rule live in `src/features/map/domain/map-zones.utils.ts`; the browser uses the same functions before it sends. Server side: the routes `src/app/api/ha/zones` and `persons` are thin shells over `MapUseCase` (`data/map.usecase.ts`: same-origin check, bounded JSON body, the home of the request, plain-sentence errors), which calls `ZonesGateway` and `PersonsGateway` (`data/zones.gateway.ts`, `data/persons.gateway.ts`) on `MapGateway` (`data/map.gateway.ts`: the states over REST and the WebSocket commands). All of them are bound in `domain/map.server.module.ts`; their interfaces and the plain-sentence errors (`map.errors.ts`) are in `domain/`.

Rows come from the live states (`zone.*`, `person.*`, `device_tracker.*`). With an administrator's token they are matched with Home Assistant's own lists (`zone/list`, `person/list`): a zone or person that is in that storage is `editable`. Without one, rows are still returned, all read-only, and `editError` says why.

## Rules

- Exactly 8 WebSocket commands may be sent: `zone/list|create|update|delete` and `person/list|create|update|delete`. The gate in `MapGateway.run` (`data/map.gateway.ts`) refuses anything else.
- Validated on the server: name 1 to 64 characters (trimmed), latitude -90..90, longitude -180..180, radius 1 to 100000 m, icon `mdi:name` or empty, zone and person ids `[a-z0-9_]{1,64}`, trackers `device_tracker.*` that exist right now.
- Deleting needs `confirm: true` in the body. Writes use the same-origin check and write rate limit of the other routes. The access token never leaves the server and is in no reply or log.
- `user_id` and `picture` of a person are never sent: Home Assistant keeps what it has.
- Errors are plain sentences: not an administrator's token (403), not editable (404), unreachable (502), invalid input (400).

## Limits

- Only zones made in the Home Assistant UI can be edited. `zone.home` and zones from `configuration.yaml` are read-only (change them in Home Assistant, Settings, Areas & zones, Zones). Likewise people from YAML.
- A person's position cannot be edited: Home Assistant derives it from the device trackers assigned to them.
- An icon cannot be cleared by an update (Home Assistant refuses an empty icon); an empty icon on creation just means none.
- Editing needs an administrator's long-lived token.

## Street map tiles

`layer=streets` serves OpenStreetMap's standard tiles (`https://tile.openstreetmap.org`), the address is fixed in the code and never taken from the request or the environment. Tiles are cached on disk in their own folder, fetched with an identifying User-Agent, up to zoom 19, under the same rate limits as the satellite tiles, and only while `DOSHY_EXTERNAL_DATA` is not switched off. Wherever they are shown the credit "© OpenStreetMap contributors" must be visible (`OSM_CREDIT` in `src/features/site/domain/site-tiles.utils.ts`). Please do not use the map for bulk downloads: see the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## The map screen (UI)

Open it from the dock (Live and Home Assistant modes, "Map"; in the compact menu under More), or the command palette ("Open the map"). It is a full-screen overlay loaded the first time it is opened (the kiosk never downloads it) and it is not part of the guest page. Esc steps back one level (placing a zone, an edit, a selection) and then closes it.

**The map.** Picture tiles (Streets = OpenStreetMap, Satellite = the Surroundings imagery) placed by the pure `src/features/map/domain/map-view.utils.ts` (Web Mercator, tiles in view, zoom about a point, pan, pinch, fitting places, scale bar) and drawn as plain `<img>` tiles with pointer events: no map library. Drag or one finger pans, the wheel and two fingers zoom about the pointer, double click zooms in, arrow keys pan and `+` / `-` zoom, and the buttons zoom in, out and show everything. The credit of the layer on screen is always shown (Streets: "© OpenStreetMap contributors", linked to the copyright page; Satellite: the credit the tile route sends in `x-tile-credit`). If the pictures cannot load (for example `DOSHY_EXTERNAL_DATA=0` switches the street map off) a notice says why; zones and people still work. Tiles fade in except on Eco and with reduced motion. The scale bar shows how long a distance is on the screen, so a zone's radius can be read off.

**Zones** are circles of their true radius in metres at their latitude. Colours: accent = editable, blue-grey = set in Home Assistant's files (read-only), green = the Home zone (read-only), dashed = passive. Tap a circle or its dot, or a row in the list, to select it. For an editable zone the form shows name, radius (a log-scale slider and a number in metres), "Exact position" (latitude, longitude), passive and icon (`mdi:name`, optional). Drag the grip in the middle of the circle to move it and the round handle on its edge to resize it: the map shows every change at once but nothing is sent until **Save**; **Undo changes** puts it back. To add one: **Add a zone**, tap the map, name it, size it, **Add zone** (100 m to start with). **Delete…** asks "Delete zone Work? Automations that use it stop working." and only then sends the delete. A save that Home Assistant refuses is rolled back with a sentence. A zone that cannot be edited says where to change it. An icon can be changed but not removed (Home Assistant refuses an empty one).

**People** come from the live `person.*` states the dashboard already polls (no extra polling), so they move on their own. A person with a position is a marker with their letter and colour from the People sheet, with a dashed circle for how far off the position may be (`gps_accuracy`, now forwarded for `person.*` by `/api/ha/states`). Tap one (or a list row) for state (home, away or the zone's name), when it last changed, the position, which tracker it comes from and the trackers assigned to them. People without a position are listed beside the map, not on it. **Edit person** changes the name and which `device_tracker.*` entities belong to them (a search box appears for long lists); **Add a person** and **Delete…** (with a confirm) work the same way. The position itself cannot be edited: the screen says so.

**Where the code is.** `src/features/map/presentation/map.screen.tsx` (shell, layer, Esc, first fit), `map-view.tsx` (tiles and gestures), `map-zones.tsx`, `map-persons.tsx` (layers), `map-side.tsx` (lists and panel), `map-zone-editor.tsx`, `map-person-editor.tsx`, `map-fields.tsx`, `map.css` and `map-side.css`; `application/map.store.ts` is the store (`useMapUi`: state plus `actions` with `init`, `destroy`, the reads, optimistic writes with rollback and the refresh of `states`) and `application/map-navigator.service.ts` is how other features open the Map (`IMapNavigator`, symbol `MAP_TYPES.MapNavigator`); the pure parts are `domain/map-view.utils.ts`, `domain/map-people.utils.ts` and `domain/map-zone-edit.utils.ts`, and the browser client is `MapHttpRepository` (`data/map.http.repository.ts`, behind `IMapRepository`, bound in `domain/map.module.ts`). Every write starts with `assertLive()` (off while a history replay shows), goes through `haFetch` (so it reaches the home on screen) and, on success, re-reads both lists and refreshes `states`.

**Small screens.** In the compact layouts (phones and 800x480) the panel is a sheet under the map: a bar until something is picked or its arrow is pressed, at most half the screen, scrolling inside. Buttons, rows, the grips on a zone and the markers are 44 px.

**Known limits.** A person's photo is not drawn (Home Assistant serves it from a local path that Doshy does not proxy; the letter and colour are used). Tiles of the level the zoom has just left are not kept under the new ones, so a first zoom to a new level shows the grey background for a moment. Resizing a very small circle by its handle starts from the handle's minimum distance from the centre (use the number box for exact values). The antimeridian is not special-cased when fitting places.
