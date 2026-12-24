# Twin sync: keeping the plan true to Home Assistant

The plan is a digital twin of the house only while it matches the house. This feature compares the plan with Home Assistant, scores how well they match, offers one tap fixes, and builds or extends the plan from Home Assistant's floors, areas and devices. Code: `src/features/twin-sync`. It never writes to Home Assistant: every fix and every sync is an edit of the plan, one undo step.

## Where to find it

- **Twin chip** in the Live view's top HUD (`Twin 87`), **Twin health** in the Tools sheet (Insight group) and the palette rows "Twin health" and "Sync plan from Home Assistant". All open one panel (`src/app/_shell/twin-host.tsx`) with two tabs: **Health** and **Sync from Home Assistant**.
- The chip is plain text with a colour band (90 and up good, 70 and up fine, below that needs attention); it does not rely on colour alone because the number is shown.

## The diff engine

`diffPlan` (`domain/twin-diff.utils.ts`) is pure: plan, Home Assistant states, the registry and the clock go in, typed findings and the score come out. The checks:

| finding | when | one tap fixes |
|---|---|---|
| `missing-entity` | a piece, door or window, room sensor, power line or item parameter (`plugEntity`, `powerEntity`, ...) is linked to an entity that no longer exists in Home Assistant (a fan set on a room counts, and a fan set on a room is bound, so it is not unplaced). Rack links count too: an extra entity of a piece of rack equipment (`Item.entities`), a rack's door contact (`Item.rack.door`, `rearDoor`) and its interior light entity, named by what they are ("PDU 1 in Main rack", "The door of Main rack"); the one-tap fixes are the same (the door and light ones remove the link from the rack, the extras from the piece) | use a renamed entity (best name match in the same domain, same area first), remove the link |
| `disabled-entity` | the entity is disabled in the registry | same |
| `unavailable` | the state is `unavailable` for 15 minutes to a day (also: the registry knows it but Home Assistant reports no state) | |
| `wrong-domain` | a lamp linked to a sensor, a sensor to a lamp, a piece linked to the weather, ... (a short table, not a guess) | use another entity, remove the link |
| `duplicate-binding` | one entity on several pieces (a note: right for the spots of one fixture) | unlink the extras |
| `unplaced-entity` | a device Home Assistant has that the plan does not show (one per device, the best entity of it: a Zigbee sensor with temperature, humidity and battery is one marker) | place it in the room of its area |
| `room-no-area` | a room linked to no area, or to an area that was deleted | link to an area nobody uses |
| `area-no-room` | an area with entities and no room | add a room for it |
| `item-moved-area` | the entity of a piece is now in another area than the room the piece stands in | move the piece to that room |
| `stale-sensor` | a temperature, humidity, illuminance, pressure, CO2, air or noise sensor silent for 12 hours (power: 3 hours), but less than a day | |
| `fan-on-light` | an entity that is a fan (a `fan.*`, or a switch named Fan, Extractor, Ventilation and the like: `docs/devices.md`) is drawn as a light fixture, so it counts, glows and is called a light ("'Fan' is drawn as a ceiling light") | **Draw it as a fan** (the piece becomes the extractor fan, or a ceiling fan when the name says ceiling; the entity, spot, turn and level stay, the size is the new kind's, a bulb icon is dropped), **Place Light as a light** (when a light of the same device, else the only light of the same area, is not on the plan: a ceiling light in the same room, linked), **Fix both**: all one undo step |
| `light-on-fan` | a light is drawn as an extractor, pedestal or tower fan (a ceiling fan with a light kit is right and never flagged) | **Draw it as a light** |
| `room-fan-unset` | a room (not an alcove) linked to an area whose Home Assistant entities include a fan (a `fan.*`, or a switch named Fan or Extractor) while the room has no fan set and no fan piece (a note, never scored; one finding per room) | **Set as the room fan** (the entities are added to the room's `fans`, nothing else changes; one undo step) |
| `rack-unracked` | a device Home Assistant keeps in a homelab like area (an area named Homelab, Lab, Server, Rack, Network, Garage, Comms, Cabinet or Datacenter) that no plan item links yet and no rack holds: the candidates of the Rack Manager's import wizard (`docs/rack-manager.md`), medium or high confidence only. One note per device, low priority, never scored (code: `src/features/racks/domain/rack-twin.utils.ts`) | **Add to rack**: mounts it, with its entities linked, in the roomiest rack that has room (from the top, one undo step; the rack is chosen when the fix is applied, so a bulk run fills one rack and moves to the next); left out when the plan has no rack (the text says to add a rack from the catalog); a device whose entities the plan already links is never added twice |
| `rack-door-open` | a rack door contact (`Item.rack.door` or `rearDoor`) has said open for longer than the rack's `alertMin` (default 10 minutes). One note per rack, never scored, snoozable; the card offers **Open rack**. Never raised in a history replay (the context is not rebuilt then) | none: close the door |
| `rack-service-down` | a service of a rack device (`Item.services`, a Proxmox guest or a TrueNAS app) whose status entity says stopped. One warning per service, names the device and the rack, never raised in a history replay. No fix: starting it is done in Proxmox or TrueNAS (`docs/rack-manager.md`, Services) | none |
| `low-battery`, `offline` | read from the maintenance board (`src/features/maintenance/domain/maintenance-auto.utils.ts`), not repeated: batteries at or below the board's threshold and devices silent for a day. The board's snooze and "this is normal" choices apply here too | open the maintenance board |

Behaviour over time (an unusual freezer, a sensor that drifts) stays in Home health (`docs/home-health.md`); the panel has a button to it.

Every finding has a stable id (`kind:subject`). **Snooze 7 days** and **Ignore** (with a short reason) are stored by that id in `plan.twin` and can be undone from "ignored or snoozed". Silenced findings count as fine in the score.

### Placing a device

`domain/twin-kinds.utils.ts` is the table from a Home Assistant entity to a catalog kind (lights by name to ceiling, floor, table, strip, sconce, pendant or track lights; climate to a thermostat; media players to a TV, soundbar or speaker; plugs, cameras, locks, alarm panels, sirens, vacuums, fans, humidifiers, water heaters, valves; motion and presence, smoke, CO, gas and leak sensors; temperature, humidity, light level, air quality, noise and pressure sensors). A test checks that every kind it names exists. Special cases that avoid clutter: a temperature or humidity sensor goes to the room chip when the room has none; a door or window contact sensor and a blind or cover bind to a free door or window of the room before a piece is added. Helpers, people, the weather, update, button, number and select entities, battery and diagnostic readings and entities Home Assistant hides or disables are never placed.

A switch is placed by what it says it is (`domain/twin-kinds.utils.ts` and `docs/devices.md`): a switch named Fan or Extractor becomes the extractor fan (`ap_extractor_fan`, at the ceiling), one named Light or Lamp a light by the words of its name, a plug a plug, any other switch a marker. A fan switch is a device of its own: the two gangs of one wall switch (a "Fan" and a "Light" of one Home Assistant device) are two markers, each found and placed separately (`markerKey` in `domain/twin-diff-coverage.utils.ts`).

Rooms the sync creates also get the fans of their area set on the room (`room.fans`), without a piece added for it; rooms that already exist are never changed, `room-fan-unset` covers them.

Where in the room: hanging pieces fan out from the middle, wall pieces go along the walls with their back to them (north wall first), floor pieces stand a little off the walls; each avoids the pieces already standing there (`domain/twin-layout.utils.ts`).

## The twin health score

0 to 100, the weighted share of what is right, explained in words in the panel:

| part | weight | counts |
|---|---|---|
| Links work | 35 | linked entities that exist, are enabled and answer |
| Devices on the plan | 25 | devices (not entities) that the plan shows, out of the devices Home Assistant has |
| Rooms match areas | 20 | rooms linked to an area plus areas that have a room, out of both |
| Sensors report | 20 | linked sensors and every battery, minus the stale, offline and low ones |

A part with nothing to compare drops out and the others share its weight (a plan with no sensor links is not scored on sensors). Nothing is scored until Home Assistant has reported states. During a history replay the comparison is paused and fixes are refused, because the states on screen are the past.

## Sync from Home Assistant (onboarding)

The Sync tab reads floors, areas, devices and entities and shows a **preview**; nothing changes until "Apply to the plan".

- **Floors** become levels (`Level.floor` keeps the Home Assistant floor id). A floor is matched to the level already linked to it, else the level with the same name, else (when the counts are equal and nothing is linked) by order; otherwise it is added as a new level. Every row has a picker: a new level, one of your levels, or leave out. Basements stack below, other floors above.
- **Areas** become rooms. An area that already has a room (linked, or matched by name) gets no new room; the name match is **saved** (`Room.areas`) so renaming the room later keeps it. A new room is sized from its device count (8 m2 plus 1.5 m2 per device, at most 40 m2), packed with the other new rooms of its level into one block with shared walls (`packRooms`), walled, and placed to the right of what is already drawn. "Join neighbouring new rooms with doors" adds the fewest doors that connect them.
- **Devices** become markers in the room of their area, one per device.
- **Re-runnable**: run it again later and it only finds what is new. Existing rooms, furniture, names and links are never changed; the only thing added to an existing room is an empty chip sensor (its area's temperature or humidity). A device you untick is remembered as skipped. What Home Assistant no longer has, or moved, is listed under "Needs your decision" and is never deleted.
- A token that is not an administrator's cannot read the device and entity registries: the sync then works from areas and what sits in them (the panel says so); disabled entities cannot be told from deleted ones.

## Server

`GET /api/ha/registry` (read only, `no-store`, cached a minute per home): `{ source, floors, areas, devices, entities }`. It first asks Home Assistant's websocket API for `config/floor_registry/list`, `config/area_registry/list`, `config/device_registry/list` and `config/entity_registry/list` (admin token; the floor list may fail on a Home Assistant older than 2024.4 and the rest still answers); when that fails it renders the template API (`floors()`, `areas()`, `area_entities()`, `floor_id()`) and answers `source: "template"`. Only those four commands are ever sent. The token never reaches the browser. The browser re-checks the answer (`parseRegistry`) and caps every list (50 floors, 500 areas, 5000 devices, 10000 entities).

## Plan data

New optional fields, bounded and sanitised when a plan loads (`withTwin` in `domain/twin-prefs.utils.ts`, called from `withDesign`; listed in `migratePlanState`):

- `Plan.twin`: `{ ignored?: { [findingId]: { reason?, at } }, snoozed?: { [findingId]: day }, syncedAt? }`, at most 500 entries each.
- `Level.floor`: the Home Assistant floor id of a level.
- `Room.areas` (existing) holds the area links the sync saves.
- Rack Manager fields on `Plan.items` (`docs/rack-manager.md`): `Item.mount`, `Item.entities`, `Item.gear` and `Item.rack`. They ride in the items array, so `migratePlanState` carries them to `withDesign`, where `withRacks` (`racks/domain/rack-sanitize.utils.ts`) bounds every field (entity ids, 12 extras, label and notes length, door minutes) and drops a mount that no longer fits or whose rack is gone. The twin reads them as bindings with two extra `BindingRef` fields, `entities` (an extra of a piece) and `door` (a rack door contact, `key` door or rearDoor), plus `light` for the interior light entity (`domain/twin-index.utils.ts`), and a `mounted` flag so "move it to another room" is never offered for a piece that lives in a rack.

Both are exported and imported with the plan (`.housey`, plan files), kept by the database as the plan JSON and its backups (the plan is stored as is, nothing new is persisted outside it), and never reach a guest link (`guestPlan` drops `twin` and the level's floor id). No database migration is needed.

## Cost

Comparing 2000 entities takes about 70 ms (`test/features/twin-sync/domain/twin-perf.test.ts`). The comparison runs after a plan edit (400 ms later) and, outside Eco, when the states change (at most every 15 seconds); Eco has no timer: it compares after plan edits and when the panel opens. The registries are read once per home and on "Check again".

## What this cannot confirm

It was built and tested on fixtures (a 3 floor house, 25 areas, about 300 entities, and 2000 for speed). The websocket registry commands follow Home Assistant's documented API; whether the owner's token is an administrator's decides `source`. Entity-to-kind choices are a heuristic: check the first sync's preview.
