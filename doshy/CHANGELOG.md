# Changelog

## 0.9.1

- **Fix: the 3D cards of the add-on said "Missing: ... import it in My pieces" for every imported model.** A page embedded in a card did not read your pieces from the server, so a Doshy that had them still showed them as missing. It does now.
- **Backup and move.** **Tools > Manage > Backup and move** exports everything in one zip (plans, versions, My pieces, model files, pictures and textures, dashboards, mobile dashboards and preferences; never Home Assistant connections, guest links or tokens) and imports it into another Doshy: a preview first (what is new, what is already there, which plans use missing pieces), then **Add what is missing** (never deletes or overwrites) or **Replace what is in the bundle**, all or nothing. Use it to move your dev server library into the Home Assistant add-on. See docs/backup.md.
- **Home Assistant dashboard:** a calendar card for the calendar you added; the generated dashboard is installed room by room with the Homelab page.

## 0.9.0

- **Real models for lights.** Any light can be replaced by an imported model ("Use a real model for this light", or **Make this a light** on a piece in My pieces). A model light keeps a real light: emitter position (X, Y, Z and presets), a glowing material that follows the Home Assistant colour and brightness, pendants hang from the ceiling with a cord and sconces stay on the wall. It shares the point-light budget with catalog lamps.
- **Real model curtains.** Replace a curtain by a Sketchfab (or imported) model with **Use a real model for this curtain**, in one undo step, keeping its wall, links and settings. Pick its role (sheer, sun-blocking, plain drape) and where it gathers; it opens and closes from its cover and, on Balanced and up, hangs and sways as real cloth: wind from an open window, a running fan and the outdoor wind, the floor, the wall and the radiator or sofa in front of it.
- **Select several and group.** Shift or Ctrl/Cmd click adds a piece to the selection, Shift or Ctrl/Cmd drag on bare floor draws a selection box, Ctrl/Cmd+A selects the level, and on touch a **Select several** button does the same. Move, turn, lift, duplicate, lock and delete act on all of them, with one undo step each. **Group** (Ctrl/Cmd+G) keeps pieces together: a click selects the whole group, a double click picks one piece. A group that holds a height adjustable desk rides with it, whatever the pieces' heights, and the desk panel lists things that stand over the desk but do not ride with an **Attach** button.
- **Rotate on all three axes.** Every piece that can tilt has Yaw, Pitch and Roll in a **Rotate** section (15 degree steps, Lay flat, Stand up, Reset tilt) and two arcs on the canvas; Shift+R pitches, Alt+R rolls. A tilted piece never sinks into the floor. Walls, stairs, pillars, ceiling lights, racks, desks, animals and robot vacuums keep yaw only.
- **Recolour imported models.** A **Colours** section for models from Sketchfab: tint the whole model or each material, with Original and Reset, no extra draw calls.
- **A desk on a contact sensor.** A worktop on two ALEX units rises and lowers with a contact sensor, with the things on it riding along.
- **Fix: a click on a thin piece (a lamp) selected the piece behind it.** Selecting a piece opens the inspector, which shifts the picture, and the click then looked again at the same screen spot; it now decides from what was under the pointer when the button went down.
- **Fix: a curtain made from a model never swayed.** On Balanced and up the cloth was never chosen to simulate (a curtain that was not yet allowed gave its place up on the first "no"), so an open window, a fan or the wind did nothing.

- **Services in the rack.** A rack device can now hold the services it runs: virtual machines, containers, apps and system services, each with a status from Home Assistant (Running, Stopped, Unavailable, Update available), CPU, memory, disk and uptime readings, and a count chip in the rack. A stopped service turns the device LED amber and Twin health says which one. **Import from Home Assistant** puts Proxmox guests and TrueNAS apps under the machine that runs them, recognises a UniFi homelab (24 port switch, Dream Machine Pro, Zigbee coordinator, a Proxmox server, an UPS found by name, the rack light), can mount a mini PC and a coordinator side by side on one shelf row when the stack does not fit, and updates pieces already in the rack without moving them.
- **A card to monitor services, `doshy-services`.** Groups of services by host in four layouts (list, grid, compact, table) with a status word and shape per service, CPU, memory, disk and uptime, a header such as "7 of 8 running", update chips and tap for details. **Update the HACS integration and restart Home Assistant.**
- **A Homelab page in the generated Home Assistant dashboard** (hosts, services by host, TrueNAS apps, services, pools and disks, backups, network, Zigbee, the rack), found from the device registry, no buttons that could stop a machine. Cameras are off the dashboard (`cameras` switch in the dashboard config).

## 0.8.2

- **Fix: the 3D cards of the Doshy add-on showed "404: Not Found".** `doshy-card` asked Home Assistant for `/api/hassio_ingress/<token>?embed=1`, which Home Assistant refuses without the closing slash. The card now asks for `/api/hassio_ingress/<token>/?embed=1`. **Update the HACS integration and restart Home Assistant.**

## 0.8.1

- **A room-first Home Assistant dashboard.** The generator (`scripts/make-dashboard.mjs`) now builds the dashboard by room: a Home page with the whole house in 3D and a button per room (temperature, humidity, lights on, doors open), one page per room (a 3D room card, then that room's lights, climate, devices, sensors, power and batteries), and house-wide pages only for Energy, People, Maintenance and the Kiosk. On phones the 3D cards show a "Show 3D" button and load only when tapped (new `lazy` option of `doshy-card`).
- **A card for dehumidifiers and humidifiers, `doshy-humidifier`.** Control one like a thermostat: drag the ring to the target humidity, see the room reading on a needle and in the centre, switch it on and off, pick its mode, and read its power, energy, temperature and water tank in chips. A comfort band (default 40 to 60 %) says Too dry, Comfortable or Too humid in words. Ring, compact, stat and tiles layouts; a plain smart plug works too. **Update the HACS integration and restart Home Assistant** for the card.
- **Update the HACS integration and restart Home Assistant** for the new card and the lazy 3D option.

## 0.8.0

- **Rack Manager.** Place real 19 inch racks (42U, 27U, 24U, 12U cabinets, open frames, wall swing-out enclosures, 10 inch mini racks) and 46 kinds of equipment (servers, switches, routers, patch panels, UPS, PDUs, NAS, Pi trays and more) in the plan. Tap a rack, or use the palette ("Open rack ...") or Tools > Racks: the door swings open, the camera moves to the front and a Rack panel shows a front elevation by U with live status LEDs and readouts. Drag or use the keyboard to move equipment, add into free U slots with "+", see the rear, search, and see capacity (used U, watts, temperature). Link each device to Home Assistant entities (state, power, temperature, usage, UPS battery); LEDs, fans and UPS bars follow them. **Import from Home Assistant** finds your homelab devices and places them. A rack **door contact** drives the real 3D door state, and an **LED strip** around the rack interior follows a light entity. Twin health notes unracked Homelab devices, doors left open and missing entities.
- **A friendlier walkthrough.** Three lighting modes (Natural, Bright, Cozy; Cozy by default) so rooms are never pitch black, no grain, a much lighter vignette, softer corner darkening and no fog starting right in front of you, smoother wall and floor textures on Eco and Light, and **no weather layer in first person**. **Crouch:** press C (toggle), hold Ctrl, or use the Crouch button on touch; you walk at half pace, pass under hanging lamps and plants, and cannot stand up under a low ceiling.
- **Real models from Sketchfab, kept cheap.** Imported models are merged by material, simplified to a near and a far level, and their pictures are shrunk to what your quality tier can use (Light: 512 px, 4000 triangles). A budget meter in My pieces shows the cost, the finder has quick filters (doors, windows, sofas, beds, kitchen, lamps) and licence and triangle limits, and **Use a real model for this piece** swaps a placed piece for a model in one undo step. Credits for each author and licence are listed in a dialog and carried in plan files. Models are not faster than the built-in pieces; they look richer for the pieces you choose.
- **Native Lovelace cards on phones.** About 200 high-severity display defects at 320 to 768 px are fixed: cards size themselves by content, text no longer collides with graphs, the thermostat dial drags only on its ring so the page scrolls, no iOS long-press menu, hover colours do not stick, and small buttons get 44 px touch areas. Light-like switches show a lamp. The weather card works in Home Assistant 2026.12. **Update the HACS integration and restart Home Assistant** to get the cards.

## 0.7.0

- **Health of the people in the house.** A new **Health** panel (Tools > Insight, the command palette, or a person on the map) shows for each person: activity rings (steps, distance, floors, exercise, energy, with goals you set), heart rate (now, resting, range), heart rate variability, sleep with stages, weight, blood oxygen, 7 and 30 day trends and streaks, and how fresh the data is. It finds the sensors by itself from the iOS Companion app, Health Auto Export and vendor integrations (Withings, Garmin, Oura and the like), and "Choose sensors" lets you map any sensor to any person and metric. With only the phone's motion sensors it says exactly what is missing. A person's marker and the "Who is where" sheet show what they are doing (walking, running, cycling).
- **To get heart rate, sleep and the rest from an iPhone:** in the Home Assistant app open Settings, Companion app, Sensors, **Apple Health Sensors**, switch the sensors on and allow access in the Health screen. Heart rate and sleep stages need an Apple Watch or another app that writes to Apple Health. See `docs/health.md`.
- **Privacy.** Doshy never stores health values; they are read live from Home Assistant. Health is not shown on guest links, the wall display, the screensaver or the mobile dashboards, and exports carry only your settings. "Hide values until tapped" and a per-person switch are in the panel, and "Counts only" in Who is where hides health too. For information only, not medical advice.
- **A native Lovelace card, `doshy-health`** (rings, summary, sleep, trend and compact variants, one person or everyone). **Update the add-on, then update the HACS integration and restart Home Assistant** for the card.

## 0.6.2

- **A fan for each room.** In Link mode a room has a **Fan** field (under Humidity sensor): pick one or several fan entities, a `fan.*` or a switch named Fan, or tap "Use Fan in this area". The room then shows a small fan button on its label in the 3D view, on its row in the rooms rail, in the Room bar and in the room's device sheet. One tap switches the fan; with several fans a long press lists them. The palette has "Switch the <room> fan on/off" rows, and "turn on the bathroom fan" or "turn off all fans" work with no fan piece placed. Controls are disabled while replaying history, and a failed call rolls back with a message. A fan piece placed in the room counts as its fan too. Twin health suggests "Set as the room fan" when a room's Home Assistant area has a fan that is not set, and the sync wizard sets it for the rooms it creates. Guest links do not carry room fans.

## 0.6.1

- No change to the app. The 0.6.0 validation run failed on one test that measured CPU time on a slow CI runner (`series-shape.perf.test.ts`). The four scale tests no longer assert on elapsed time; they still run the 40-entity, 2000-entity and 300-socket cases and check their results. The speed is measured by the benchmarks in `scripts/perf`.

## 0.6.0

- **A refined look: Atelier.** The new default theme (with a light twin) uses warm ink and parchment, one brass accent and a cool data colour. Titles and key readings are set in a serif, the interface keeps Geist, and figures are tabular. Panels are matte with hairlines, a lit top edge and engraved rules; motion is calm and short. The wall display shows one large serif clock, and the app, the HA add-on and the HACS integration have new brass house icons. The native Lovelace cards default to an `atelier` look. Your saved theme choice is kept; pick Atelier under Settings, Appearance. The other six themes are still there.
- **Fans are not lights.** A switch named Fan, Extractor, Ventilation and the like (also in Romanian, German, French, Spanish and Italian) is now a fan: it is not counted as a light, does not glow, and is left out of "all lights" scenes and commands. Twin health shows "'Fan' is drawn as a ceiling light" with **Draw it as a fan**, **Place the light** and **Fix both**. New piece: a bathroom extractor fan with a spinning impeller.
- **Small fixes.** The phone strip fits from 360 to 430 px wide, and the notices tray no longer blocks taps on the first room or tool at 800x480.
- **Update the add-on** once the image has built. The HACS integration changed (new default card look and icon): update it in HACS and restart Home Assistant.

## 0.5.0

- **A new interface.** One labelled mode bar (Live, Plan, Furniture, Link) with pinnable tools and a searchable Tools sheet replaces the icon wall. One Layers pill and sheet (Overlay, Time, Events), one Notices tray, one Settings dialog, a tool rail for editing, a glance strip, a Scene popover, one-tap rooms, and skeleton, empty and error states on every panel. The HA mode is now called Link. Esc closes the topmost panel everywhere.
- **Digital twin.** Twin health score and fixes, sync from Home Assistant areas and devices, floor plan import (DXF, SVG, GeoJSON, RoomPlan JSON, pictures), a history replay bar and event timeline, room climate heatmaps, heat leaks, "why was it cold", overheating analysis, electrical, water and network layers with Wi-Fi coverage, and fused presence with person markers.
- **Performance.** The sun shadow is redrawn only when something moves, panels no longer re-render the scene, the first load is smaller (about 16 percent less JS on the wire) and paints sooner, and backups no longer block the server.
- **Hallway.** You can walk back up the exit stair, and the doorway, floor and ceiling render correctly.
- **Update the add-on and the HACS integration** (the integration changed in 0.4.2 and 0.4.3 only).

## 0.4.5

- KALLSO bench and shoe storage are separate pieces. The building hallway can be left in first person (stair to the street, lift) and its doors and lift can be customised. First person has a jump (Space, or the Jump button on touch). Height-adjustable standing desks with animated legs, items riding the desk top, and optional Home Assistant control. The app can now set `number` and `input_number` entities, within their own range.

## 0.4.4

- Furniture is empty and appliances, pillows, books, gadgets and 3D printers are separate placeable items. "Separate built-in parts in this plan" converts an existing plan in one undo step. Walls that carry a device (a wall-mounted TV, for example) are never cut away. The hallway entrance is drawn for walls a hair off straight.

## 0.4.3

- **Fix: the HACS integration failed to load in Home Assistant ("Setup failed for custom integration 'doshy': Unable to import component").** Two mistakes that the test stand-ins accepted and the real Home Assistant refuses: the card-look form passed `translation_key=None` to a selector (an import error), and the sidebar panels were registered with a `show_in_sidebar` argument that Home Assistant does not have (a panel with no title and no icon is now what hides it from the sidebar). New tests run the integration inside a real Home Assistant (`tests/real_ha`), and the stand-in refuses unknown panel arguments. **Update the integration in HACS and restart Home Assistant.** No add-on change.

## 0.4.2

- **Fix: the card and the sidebar entries of the HACS integration still showed the plain http address (the mixed content message) on https.** Cause: the Supervisor answers `ingress_url` as `/api/hassio_ingress/<token>/` followed by the add-on's `ingress_entry`, which this add-on had set to `/`, so the address ends in two slashes; 0.4.1 did not accept that, never found its own address and never told the integration. Doshy now reads the address from either field, and the add-on no longer sets `ingress_entry`. **Update the add-on to 0.4.2, then reload the dashboard** (and update the integration, HACS, restart Home Assistant, for the rest of this list).
- `GET /api/index` says why when it has no ingress address (`ingressError`: `not_addon`, `supervisor_unreachable`, `supervisor_timeout`, `supervisor_http_<status>`, `supervisor_bad_body`, `no_ingress`, `bad_ingress_url`). The Supervisor is waited for 3 seconds (was 1.5) and asked again after 5 seconds (was 30), and `HASSIO_TOKEN` counts as well as `SUPERVISOR_TOKEN`.
- Integration: the cards and the sidebar entries no longer depend on the first answer. The panels open a small page that asks where Doshy is when they open; the card asks again (bounded, with growing pauses, and when Home Assistant reconnects) until it has the ingress address; the integration asks Doshy right then when it does not know it yet, and again after 5, 15, 45, 120 and 300 seconds while the answer may get better. When ingress cannot be used they say why in plain words, with a line to copy, and a **Try again** button.
- Integration: diagnostics without any tools: **Settings > Devices & services > Doshy > Configure > Check the connection to Doshy**, and the page `/doshy-diagnostics` (administrators), which also checks the ingress session in the browser.
- The integration serves its card files with `Cache-Control: no-cache`, so a HACS update is never shown from an old copy in the browser.
- The ingress front server accepts a request for `//` (what the Supervisor sends for `ingress_entry: /`).

- **New: 30 native Lovelace cards in the HACS integration** (no iframe, no Doshy server, so they work on any https dashboard): charts (`doshy-chart` with line, area, step, spline, bar, stacked, scatter, bands, thresholds, compare, zoom), `doshy-pie`, `doshy-bar`, `doshy-radar`, `doshy-treemap`, `doshy-gauge`, `doshy-stat`, `doshy-sparkline`, `doshy-histogram`, `doshy-heatmap`, `doshy-timeline`; energy (`doshy-energy-flow` with animated particles, `doshy-power-now`, `doshy-energy-bars`, `doshy-energy-sankey`); home (`doshy-button`, `doshy-lights`, `doshy-climate`, `doshy-room`, `doshy-scenes`, `doshy-media`, `doshy-weather`, `doshy-people`, `doshy-covers`, `doshy-quick`, `doshy-ticker`, `doshy-clock`, `doshy-hero`, `doshy-sensors`, `doshy-floorplan`). They use the Look system (12 presets, card styles), every part of a card is an element you can style (colour, size, font, border, glow, animation, icon, actions), style rules by state, visibility conditions, templates, and a visual editor. Settings > Devices & services > Doshy > Configure > **Look of the native Lovelace cards** sets one default look for all of them. Update the integration (HACS), restart Home Assistant and reload the dashboard; add a card with **Add card > Doshy**. See docs/lovelace-cards.md.

## 0.4.1

- The HACS integration now opens Doshy through ingress when it runs as this add-on: the main panel, the per-dashboard sidebar entries and `type: custom:doshy-card` work on https and Nabu Casa dashboards, with no port, proxy or setting. Doshy tells the integration its ingress path in `GET /api/index` (`ingress`, `addonSlug`, read from the Supervisor). Update the integration (HACS, restart Home Assistant) as well. With both installed, switch off "Show in the sidebar" for the integration's main entry to avoid two Doshy entries.

## 0.4.0

- Doshy opens in the Home Assistant sidebar through ingress (like Zigbee2MQTT): works over https and Nabu Casa, behind Home Assistant's login, with no port or reverse proxy. Port 3000 still works. Inside the sidebar there is no offline copy and guest links cannot be made (use the direct address for those).

## 0.1.0

- First release of the add-on.
