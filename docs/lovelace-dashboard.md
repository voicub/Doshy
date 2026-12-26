# A Doshy dashboard for Home Assistant, by room

A complete, responsive, **native Home Assistant dashboard** organised by **room**, not by type of device: a Lovelace sections dashboard that lives in Home Assistant's own dashboard system (Settings > Dashboards, the sidebar, the raw configuration editor), not a page of the Doshy app. **Home** shows the whole house, with the Doshy 3D home in a card; then **one view per room**, each with that room's 3D view, what you can do in it and what it measures; a **Homelab** view that monitors the servers and the services on them; then the few views of what is truly house wide (Energy, People, Maintenance) and the wall tablet's Kiosk. It is built from the [Doshy cards](lovelace-cards.md) and Home Assistant's own cards, in the look of your Home Assistant theme (the cards follow its colours, fonts and radii: [Follow Home Assistant](lovelace-cards.md); the warm Atelier look of [visual-direction.md](visual-direction.md) is opt-in). It runs on a phone, a wall tablet or a Raspberry Pi screen and a big desktop monitor. The file is made by a generator from the entities of your home, so it names only what you have, and you can make it again after adding devices.

- Dashboard: [home.yaml](lovelace-dashboard/home.yaml) to paste into the raw configuration editor, and [home.json](lovelace-dashboard/home.json), the same dashboard as the configuration object Home Assistant's `lovelace/config/save` command takes (`{ "title": ..., "views": [...] }`). Both were made for the home they were built from; yours will differ: see [Make it for your home](#make-it-for-your-home).
- Generator: `scripts/make-dashboard.mjs` (no dependencies), settings in [docs/lovelace-dashboard/dashboard.config.json](lovelace-dashboard/dashboard.config.json)

## What it looks like

These are renders of the real Doshy cards on the [fake Lovelace page](lovelace-cards.md#verifying-without-home-assistant) with made up values, not screenshots of Home Assistant. Two kinds of card cannot run there and show as dashed boxes: Home Assistant's own cards (alarm panel, map, lists, logbook, weather, glance) with the card's name, and the **3D cards**, which are frames around Doshy itself: the box says which view the real card asks for (`3d` or `room:<name>`), its shape and whether it waits for a tap. Everything else is the real card.

| Home on a phone, 390 px (the 3D view waits for a tap, the room buttons keep two columns) | Wall tablet, 1024x600 |
| --- | --- |
| ![Home on a phone](lovelace-dashboard/shots/home-390x844-dark.webp) | ![Kiosk view on a tablet](lovelace-dashboard/shots/kiosk-1024x600-dark.webp) |

![Home on a desktop, dark](lovelace-dashboard/shots/home-1366x768-dark.webp)

![Home on a desktop, light](lovelace-dashboard/shots/home-1366x768-light.webp)

| The Office on a desktop: 3D view, lights, thermostat, dehumidifier, readings, power | The Office on a phone |
| --- | --- |
| ![Office](lovelace-dashboard/shots/office-1366x768-dark.webp) | ![Office on a phone](lovelace-dashboard/shots/office-390x844-dark.webp) |

| The Bathroom (the washing machine is here) | Energy, who uses it by room |
| --- | --- |
| ![Bathroom](lovelace-dashboard/shots/bathroom-1366x768-dark.webp) | ![Energy](lovelace-dashboard/shots/energy-1366x768-dark.webp) |

| Maintenance: every item names its room | People (health values are hidden until tapped, by design) |
| --- | --- |
| ![Maintenance](lovelace-dashboard/shots/maintenance-1366x768-dark.webp) | ![People](lovelace-dashboard/shots/people-1366x768-dark.webp) |

The Homelab view (made up values: one service is stopped on purpose, so you see what a problem looks like):

![Homelab on a desktop, dark](lovelace-dashboard/shots/homelab-1366x768-dark.webp)

| Homelab on a desktop, light | Homelab on a phone, 390 px |
| --- | --- |
| ![Homelab, light](lovelace-dashboard/shots/homelab-1366x768-light.webp) | ![Homelab on a phone](lovelace-dashboard/shots/homelab-390x844-dark.webp) |

## The views

Every view is a `type: sections` view. The tab bar reads Home, the rooms in the order of the config (the Homelab view stands where the `homelab` area stands in `areas.order`), Energy, People, Maintenance, Kiosk. Every view has a stable `path` (`/<dashboard>/<path>`), so a link, a bookmark or a navigation action to it never changes.

| View | Path | What it shows |
| --- | --- | --- |
| **Home** | `home` | Badges for people, weather, alarm and leaks. The greeting with status chips and the weather. **The whole house in 3D.** One button per room (name, temperature, humidity, lights on, doors open: they read the live states; a tap opens the room; the Homelab's says how many services run), two columns on every screen. The alarm panel, scenes and six quick actions. The power of the house (a flow diagram on big screens). What needs attention. The **Homelab** room button reads "19 of 20 running" (counted live from the states) and opens the Homelab view. The people. |
| **One view per room** | the area id with hyphens: `living-room`, `office`... | See [A room view](#a-room-view). Rooms are the Home Assistant areas that hold something, in the order of `areas.order`. |
| **Homelab** | `homelab` | The servers and the services on them: a status strip, the hosts, the services by host, the TrueNAS apps, storage and disks, backups, the network, the Zigbee coordinator, the rack and 24 hours of history. See [The Homelab view](#the-homelab-view). |
| **Energy** | `energy` | Power now (the house, a diagram of the biggest devices), energy over time and cost, and **who uses it by room**: a ranking of the power of every device and of its energy, each named with its room ("Office: Dehumidifier"). |
| **People** | `people` | Who is home, health rings per person (values hidden), a week of presence, a map. |
| **Maintenance** | `maintenance` | What needs care in the whole house. **Every item names its room** ("Bathroom: Flood battery"; what has no room says "House") and lists are **grouped by room**, in the order of the tab bar: updates available, low batteries and a ranking of all of them, leaks and the washing machine, automations, to do lists and calendar, notices. |
| **Kiosk** | `kiosk` | A wall display: a big clock, weather, people, **one big button per room** that opens the room's view, the **house in 3D** (loaded at once, no button first), the thermostat and the power as a ring, six big action buttons, scenes, one rotating alert. Few cards, large targets, nothing to drag; on an 800x480 screen the third section sits under the first two, so it scrolls once. |

The things that used to be views of their own are where they belong: the thermostat and the dehumidifier in the room they are in, the media players, doors, windows and motion sensors in their rooms, the alarm panel on Home, the temperature and humidity of every room in that room's own view (and as the line on its button).

### A room view

One coherent page, chosen by what the room actually has (the generator looks at the room's entities, never at a list written for one home). A section appears only when the room has something for it.

| Section | Holds |
| --- | --- |
| **Header** (two columns wide on a big screen) | The room's name and icon with **state badges**: temperature, humidity, who is there, the alarm (the Hall has the alarm panel's device), doors and windows, leaks (five on a desktop, two on a phone, where a heading has no more room); a **Home** chip that goes back to the Home view; and the **3D room card**. |
| **Lights and scenes** | The room's lights as glowing orbs (tap to switch, drag to dim) and its scenes and scripts as chips. |
| **Climate control** | The room's thermostat (`doshy-climate`, only in the room whose area it is in) and the **dehumidifier or humidifier** as the ring `doshy-humidifier`, with the power, energy, temperature, "connected" and plug entities of the same device and the room's own humidity sensor as companions ([lovelace-cards-humidifier.md](lovelace-cards-humidifier.md)). |
| **Devices** | A fan as a button whose icon spins while it runs, covers (blinds, shutters) you drag, plugs, media players (a list, and a player card for each one that is playing), the washing machine as a progress gauge and a state. |
| **Climate** | The readings of the room as tiles with sparklines and comfort colours (temperature, humidity, CO2, light level, pressure); a chart of temperature and humidity today on a tablet or desktop. |
| **Power** | Power and energy of the devices in this room (the washing machine in the Bathroom, the dehumidifier and the PC in the Office), tiles with sparklines and a chart on a tablet or desktop. |
| **Doors, motion and leaks** | The states of the room's doors, windows, motion, presence and vibration sensors, their day as a timeline (tablet or desktop), leak sensors (and the room's cameras, a still picture with the live view only on a tap, when the config switches `cameras` on). |
| **Batteries and updates** | The battery levels of the devices in this room as a ranking, the ones that are low, the updates available. |

### The Homelab view

A monitoring page for the servers and what runs on them, **found from Home Assistant's device registry** (the platform and the device of every entity), not from a list of ids: it works for a Proxmox and TrueNAS home without writing anything, and says nothing for a home without them. A section exists only when the generator finds its entities. The committed file was made for a home with two Proxmox nodes, a TrueNAS VM, UniFi gear, a SLZB Zigbee coordinator and a rack light; the counts are the distinct entities of each section in it.

| Section | Holds | Entities |
| --- | --- | --- |
| **Homelab** (header, two columns wide) | A way home and the **status strip**: one compact line of status dots per group (Services, Hosts, Storage, Backups, Network, Zigbee, and the UPS only when there is one) under a summary such as "34 of 35 running" that turns red when something is stopped. | 93 |
| **Rack in 3D** (two columns wide, next to the header) | The 3D rack of your plan in a `custom:doshy-card` (`view: rack`, or `rack:<name>` with `homelab.rackView`): door open, camera on its front, the devices with their LEDs, the strip light, the bulb ring that switches the rack light, and on a wide card the front view of the rack beside it (`panel: true`). Only with `cards3d`, and only when the registry shows rack readings or the config names the rack. A phone shows the **Show 3D** button first. | 0 |
| **Hosts** | The Proxmox nodes (Thor, Odin): status, CPU, memory, uptime, "update available", and a ring gauge of CPU and memory each. | 10 |
| **Services by host** | Every Proxmox guest (VM and container) under the node the registry says hosts it, with CPU, memory and uptime: a list on a phone, a table on a tablet or desktop. A guest whose host the registry does not agree on goes under **Cluster**. | 36 |
| **<name> apps** (Nasty) | The TrueNAS apps with "update available", and the TrueNAS services (SMB, NFS, SSH...). | 30 |
| **<name>: system and storage** | CPU and memory rings, the system row (up to date or update, uptime), alerts, the pools (healthy or not), free space by pool, the biggest datasets, disk temperatures. | 40 |
| **Backups** | Backup status and last backup of every Proxmox node, the backup server guest (PBS) and its storage usage, Home Assistant's own backups. | 11 |
| **Network** | The UniFi gateway and switches: state, CPU, memory, uptime, firmware; clients per WLAN when UniFi reports them. | 19 |
| **Zigbee** | The SLZB coordinator and the Zigbee2MQTT bridge (connection, firmware update), the coordinator's connections and chip temperatures. | 9 |
| **Rack** | The rack light as a one tap light, a rack temperature sensor if there is one, and **the UPS only when entities with `ups` in their id exist** (the TrueNAS "UPS service" is a service, not an UPS). | 3 |
| **Last 24 hours** | Host CPU and memory and the free space of every pool as charts (tablet or desktop), the same as tiles with sparklines on a phone. | 7 |

How it decides:

- **Proxmox**: a device of the `proxmoxve` platform is a node, VM, container or storage by its model. Every device exists **once per config entry** (two entries listing the whole cluster give every entity a twin with a `_2` id): one set is used (the lowest suffix) and the other is left out of the whole dashboard. The host of a guest is the registry's `via_device_id`, read from every copy; when the copies disagree (storages do) the guest goes under **Cluster**, unless `homelab.guestHost` names it. The entity ids of a guest say nothing (`binary_sensor.loki_status` is the guest "huginn"): everything is found through the device.
- **TrueNAS** (`truenas_link`): the devices System, Datasets, Disks, Services and Apps; an app's update entity is the one of the same name.
- **Everything the view shows is in the Homelab area**, whatever area Home Assistant gave it (the Proxmox nodes of a home may sit in the Office), so no room page holds them, and Maintenance lists their updates under the **Homelab** label ("Homelab: Sonarr app update").
- **Never a button.** The detector only picks sensors, binary sensors, updates and the rack light. The Proxmox start, stop and restart buttons, the TrueNAS actions and switches are never offered on any card.
- **Words, not colour alone, and no raw ids**: every row has its status in words (Running, Stopped, Unavailable, Update available) and a name made from the device ("Core chip temp", "Nasty apps").

`dashboard.config.json` has an explicit override map, `homelab` (see [Settings](#settings-dashboardconfigjson)). When the config says `"require": true`, the generator **refuses to write a dashboard without a Homelab view** (for example when Home Assistant answered the registry with areas only, without devices) instead of silently leaving it empty.

### The room mapping

A room is a Home Assistant **area**. The generator decides which area an entity is in, in this order: the explicit `assign` map of the config (your word wins), the area Home Assistant gives the entity, which is **its own area, else the area of its device** (most entities have none of their own), then a name fallback (`ripple_livingroom_motion` is in Living Room, `office_mini_desk` in Office). An entity with no room anywhere is left out of the room views; it appears only where it is house wide (power and energy on Energy, people, and labelled "House" in Maintenance).

The Doshy plan has its own room names, and the 3D room card finds a room **by its name** (not case sensitive; a name that matches no room shows the whole plan, which is why the generator never writes a 3D card for an area with no plan room). The `planRooms` setting maps areas to plan rooms:

| Area (view) | Plan room shown in the 3D card |
| --- | --- |
| Living Room (`living-room`) | Living & kitchen |
| Kitchen (`kitchen`) | Living & kitchen (the plan has one open room for both: the two views show the same 3D room) |
| Hall (`hall`) | Hall |
| Office (`office`) | Office |
| Bedroom (`bedroom`) | Bedroom |
| Bathroom (`bathroom`) | Bathroom |
| Patio (`patio`) | Patio |
| Balcony | Patio (the plan calls the outdoor room Patio and lists the Balcony area in it; the Balcony area holds nothing, so it has no view) |
| Homelab (`homelab`) | the rack, not a room: the Homelab view has one 3D card, `view: rack` (or `rack:<homelab.rackView>`); it is not a room page ([The Homelab view](#the-homelab-view)) |

Doshy lists the areas a plan room covers (the plan's `areas`): this table was read from the owner's plan. If you rename a room in Doshy, change it here.

Cards inside a section are placed in a 12 column grid. The committed file has 13 views and, besides 82 headings: 114 Doshy cards of 22 kinds (bar, button, chart, climate, clock, energy-bars, energy-flow, gauge, health, hero, humidifier, lights, media, people, power-now, quick, scenes, sensors, services, stat, ticker, timeline), 51 built-in cards of 9 kinds (alarm-panel, calendar, entities, entity-filter, glance, map, tile, todo-list, weather-forecast) and 10 of the 3D card (one on Home, one on the Kiosk, seven in the rooms that have a plan room, one on the Homelab for the rack). Nothing needs a card that is not installed: no card_mod, mushroom, button-card, mini-graph-card, apexcharts or auto-entities. The update and battery lists use the built-in `entity-filter` card with explicit entity ids.

## Install

1. Install the Doshy integration with HACS and set it up ([home-assistant.md](home-assistant.md)), restart Home Assistant, and hard reload the browser. The integration loads the Doshy cards on every dashboard (`/doshy-card/cards/doshy-cards.js` and the 3D card); there is no resource to add.
2. **Settings > Dashboards > Add dashboard > New dashboard from scratch**, give it the address **`doshy-home`** (the buttons and chips of the file navigate to `/doshy-home/<view>`; another address: set `dashboardPath` in the config and generate again), open it.
3. Top right, **three dots > Edit dashboard > three dots > Raw configuration editor**, select everything, paste the content of `home.yaml`, **Save**. (Through the websocket API: create the dashboard with `lovelace/dashboards/create`, then send `home.json` with `lovelace/config/save` and the dashboard's `url_path`; it is stored as it is, and the frontend checks the cards when it draws them.)
4. Or, for a dashboard kept as a file (YAML mode), copy `home.yaml` next to your configuration and register it under `lovelace: dashboards:` with `mode: yaml` and `filename:`.

Prerequisites:

| Needed | For |
| --- | --- |
| Home Assistant 2026.4 or newer (what the integration asks for) | sections views, `heading` badges, `entity` badges, `grid_options`, screen conditions, the `navigate` action |
| The Doshy integration from HACS | every `custom:doshy-*` card |
| The Doshy add-on, or a Doshy address your browser can open over https | the 3D cards (see below) |
| The recorder | charts, sparklines, heatmaps, timelines, trends |
| The Energy dashboard set up (optional) | the generator then adds Home Assistant's own energy cards to Energy; without it the dashboard uses your own power and energy sensors |
| card_mod (optional) | nothing here uses it; see [lovelace-cards.md](lovelace-cards.md#customizing-from-outside-card_mod-parts-css-variables) if you want to restyle |

### The 3D cards

`cards3d` in the config (on in the committed file; `--no-3d` leaves them out) adds the iframe card `custom:doshy-card` ([lovelace-card.md](lovelace-card.md)): `view: 3d` on Home and in the Kiosk, `view: room:<plan room>` in every room view that has a plan room. They need Doshy itself: with the **Doshy add-on** the card reaches it through Home Assistant (ingress) and works over https and Nabu Casa with nothing to set; with Doshy somewhere else it needs an address the browser can open, and an **https dashboard cannot show an http Doshy** (the card says so in a note of its own instead of showing a blank frame; set `url` on the card, or the integration's address, to an https one). When Doshy cannot be reached the card shows its own explanation (Doshy did not answer, is not running, mixed content), with a **Try again** button: the rest of the view keeps working. Every other card of the dashboard talks to Home Assistant directly and does not need Doshy at all.

Why the cards are built the way they are:

- **One 3D card per view, never more.** An iframe with a 3D scene is the heaviest thing a dashboard can hold. The Home view and the Kiosk have only the house; a room view has only its room; the Homelab view has only its rack.
- **A shape, not a height.** `height: 4/3` is a ratio, so the card is about 500 px tall in a two column section on a desktop and about 270 px on a phone, from one setting.
- **Interactive**, so a tap on a lamp or a plug in the 3D scene switches it (`interactive: true`).
- **A "Show 3D" button on a phone.** `lazy: phone` is an option of the card (added for this dashboard): under 600 px wide it first shows only its name and a **Show 3D** button, and asks for nothing and loads nothing until it is tapped. An interactive frame takes the touch away from the page's scrolling (your finger on a 3D scene turns the house, it does not scroll), so a phone should not open one nobody asked for. The Kiosk house card has `lazy: false`: it is a wall screen, the house is there.
- **The rack card** (Homelab view): `view: rack` shows the first rack of your Doshy plan, `view: rack:<name>` the one with that name in the Rack panel (not case sensitive; the config key `homelab.rackView` writes the name; leave it out when the plan has one rack). It is `height: 16/9`, `interactive: true`, `lazy: phone` like the other 3D cards, and `panel: true`, which lays the rack's front view (device names, status LEDs and readings, no editing) over the left of the 3D view when the card is 600 px wide or more. The generator cannot read the plan's rack names (Doshy's plan API is not part of the generator's read only sources), so the name is a config setting. It needs the Doshy integration of this release (the card file learns `rack` and `panel`): update it with HACS and restart Home Assistant.
- **The floor plan card** (`doshy-floorplan`) is not used: it needs the plan pasted into the card, and Doshy keeps your plan in its own database, which has no export to that card.

## Make it for your home

```
node scripts/make-dashboard.mjs --url http://localhost:3001 --out docs/lovelace-dashboard/home.yaml --json docs/lovelace-dashboard/home.json
```

The dashboard does not need Doshy at all once it is in Home Assistant (the 3D cards apart): the Doshy cards are Home Assistant custom cards that read `hass` directly. The generator only needs a **list of your entities** and which room each is in, and gets them in one of three ways:

- `--url` the address of a running Doshy server, as a read only source of entity ids and rooms (it makes GET requests of `/api/ha/states`, `/api/ha/areas`, `/api/ha/registry` and `/api/ha/energy-prefs`; it never writes to Home Assistant and never reads a state value, only ids, names, device classes, units, the registry category, platform and device; the Doshy server is flaky under load, so an answer of the wrong shape is asked for again up to four times, and a registry that stays area-only is said out loud on stderr). The rooms it gets are Home Assistant's: an entity's own area, else its device's.
- `--file states.json`, the states as Home Assistant gives them, exported from your own Home Assistant: `hass-cli --output json state list > states.json` (the Home Assistant command line client), or the REST call `GET /api/states` with a long lived access token. Optional `--areas-file areas.json` (`{ "areas": [{ "id", "name" }], "entityArea": { "entity_id": "area_id" } }`; `entityArea` should hold each entity's own area, else its device's) puts entities in rooms, and `--registry-file registry.json` (`{ "entities": [{ "id", "category", "hidden", "platform", "deviceId" }], "devices": [{ "id", "name", "model", "viaDeviceId" }] }`: the shape of Doshy's `/api/ha/registry`; the devices make the Homelab view) leaves out the settings entities; without them rooms are guessed from the names where an area is given and settings are left out by name.
- `--ids list.json`, a list of entity ids (the rest is guessed from the names).

More options: `--home <id>` (a Doshy home), `--config <file>`, `--look <preset>`, `--no-3d`, `--title <text>`, `--out <file>`; `--json <file>` also writes the dashboard as JSON (the `home.json` twin); without `--out` and `--json` it prints the YAML.

How it chooses: a card appears only when what it needs exists (no thermostat in a room, no thermostat card; no homelab devices, no Homelab view); switches that are device settings (do not disturb, child lock, UniFi rules and so on) are left out by the registry category and by name; cameras are left out of the dashboard (the config switch `cameras` brings them back: one per physical camera, the medium resolution channel); occupancy sensors over motion sensors for presence. The companions of a dehumidifier are the entities of the same device (their ids start with the humidifier's, `office_dehumidifier_power` for `humidifier.office_dehumidifier`), diagnostics included. Every id in the file came from the input: the tests check that, and that the YAML reads back to the same data.

### Settings (`dashboard.config.json`)

| Key | What it does |
| --- | --- |
| `title` | The dashboard title |
| `dashboardPath` | The address of the dashboard in Home Assistant (`doshy-home`): the navigation actions need it |
| `cards3d` | `true`: the 3D cards (the house on Home and in the Kiosk, a room in each room view that has a plan room, the rack in the Homelab view); `false`: none |
| `planRooms` | `{ "office": "Office" }`: the room of the Doshy plan an area shows in its 3D card, by name. An area that is not here has no 3D card. Several areas may share a plan room |
| `roles` | `{ "switch.x": "fan" \| "light" \| "plug" \| "protected" }`: what a switch is. A `protected` switch (the mains, the heating relay, the washing machine's plug) is never given a toggle button |
| `names` | `{ "switch.x": "Bathroom fan" }`: display names where the friendly name is not good |
| `hide` | Ids to leave out |
| `hidePlatforms` | Entity registry platforms (integration domains, e.g. `ripple_presence`, the Ripple Wi-Fi presence sensors) whose entities are left out everywhere: room chips, motion rows, attention lists, Kiosk, People, counts. Without a registry answer, `ripple_presence` entities are matched by the id `binary_sensor.ripple_*` / `sensor.ripple_*` (no other platform is guessed) |
| `assign` | `{ "light.rack_light": "homelab" }`: put an entity in an area by hand (it wins over everything) |
| `areas.order` | The order of the rooms in the tab bar; the areas that are not listed follow by name |
| `areas.skip` | Areas that are not rooms (they get no view) |
| `areas.merge` | `{ "kitchen": "living_room" }`: the first area's entities go to the second, and the first has no view |
| `areas.names` | `{ "living_room": "Living & kitchen" }`: a different name for a room |
| `look` | A Look preset written on every Doshy card |
| `cameras` | `false` (the default): no camera entity and no camera card in any view. `true`: the cameras of each room view come back (a still picture, live view on a tap) |
| `homelab` | The Homelab view's overrides: `require` (`true`: no dashboard without a Homelab view), `area` (the area id the view takes, default `homelab`), `hosts` (`{ "thor": { "name": "Thor", "where": "in the rack" } }`, by the lowercase name of the Proxmox node), `names` (`{ "ha.thor.housey.ro": "Home Assistant" }`, by the guest's device name), `guestHost` (`{ "paperclip": "odin" }`: the host of a guest the registry does not settle), `truenas` (`{ "name": "Nasty" }`, the name of the NAS in titles), `rack` (`{ "lights": ["light.x"] }`: lights that are the rack's besides the ones with `rack` in the id), `ups` (ids of UPS entities the id does not name), `hide` (ids to leave out of the Homelab view) |
| `homelab.rackView` | The name of the rack the Homelab view's 3D card shows, as the Rack panel names it (`"Wall rack 6U, 450 deep, swing out"` for a rack nobody renamed; not case sensitive). Empty or missing: the card asks for `rack`, the first rack of the plan. With a name, the card is written even when the registry shows no rack light or UPS. Not to be confused with `homelab.rack`, which lists rack lights |

The committed `home.yaml` is the generator's output for the owner's home with this file and nothing edited by hand.

## Look, styling, editing

- **One look for all cards.** The cards carry no `look`, so they follow the integration: **Settings > Devices & services > Doshy > Configure > Look of the native Lovelace cards** switches every card of every dashboard (Follow Home Assistant by default: `look: ha`; Atelier is opt-in, `--look atelier` or Configure > Look). To pin one look in the file, generate with `--look aurora` (or `look` in the config): it writes `look: { preset: aurora }` on each Doshy card.
- **Per card styling** uses the cards' own `elements:` (colour, size, font, glow, animation of each part), `rules:` (style by state) and `visibility:`: see [lovelace-cards.md](lovelace-cards.md#elements-and-style-settings). The fan button is an example: a rule on the fan spins its icon and writes Running or Off.
- **Edit by hand** in the raw editor or the card editors. Regenerating writes a new file: put what you can in `dashboard.config.json` (`roles`, `names`, `hide`, `assign`, `planRooms`, `areas`, `look`) so the new file has it, and copy any card you edited from the old file.

## Responsive behaviour and its limits

What the sections view does for you: sections are columns at least about 320 px wide, so the view shows 1 column on a phone, 2 at 800 px, 3 at 1024 px and up to 4 (`max_columns: 4`) on a big screen; `dense_section_placement: true` packs the sections; `column_span: 2` makes a section two columns wide where there is room (it is clamped on a narrower screen); inside a section every card sits on a 12 column grid by its `grid_options` (`columns`, and `rows`).

What this dashboard adds:

- **`rows: auto`** on every Doshy card unless it has a fixed shape (the thermostat dial, charts): a card with a fixed number of rows is cut off when its content is taller, and how tall that is depends on the width; `auto` takes the card's own height.
- **Screen conditions** (`visibility` with `condition: screen` and a media query) swap a dense card for a compact one: under 600 px the flow diagram, the energy bars, the charts, the timelines and the weather forecast give way to a stat, a sparkline tile, a glance or a compact weather, and the readings on the room buttons of Home lose their dots so they fit half a phone; the header of a room view has two headings, one with two badges for a phone and one with five.
- **The 3D cards are one per view and wait for a tap on a phone** (see above).
- **Doshy cards adapt themselves**: orbs and tiles wrap, the clock and the greeting size to the card, charts draw fewer points on a narrow card.
- **A Kiosk view** instead of a magic layout: Home Assistant cannot pick a view by screen size, so the wall tablet opens `/<dashboard path>/kiosk` (bookmark it, or set it as the default view of that device's dashboard).

What it cannot do: change which view opens by screen size; hide a whole section by width (only cards, so a section with only hidden cards would show an empty heading: the generator hides the heading with its cards); size built-in cards by their content in a way you control (they use their own heights); react to the height of the screen; make a 3D card cheaper once it is open (a view holds one, and a phone waits for a tap). Home Assistant's sidebar takes about 250 px on a desktop, so a 1366 px window shows one column fewer than the page width suggests (the render on the fake page does not draw the sidebar).

## Privacy

- **Health.** `doshy-health` is set to `hide_values: true`: the rings show dashes until someone taps Show values. That is not access control: everyone who can open the dashboard can tap it. Leave the People view out of a dashboard on a shared wall screen (or generate without people).
- **Where people are.** The map card and the person badges show locations. The map is not on phones and loads only when the People view is open.
- **Cameras** are off (`cameras: false`). With `cameras: true` the cards show a still picture and open the live view only on a tap: do not put a room with a camera on a wall display in a public place.
- **The 3D cards** show your floor plan and let anyone who can open the dashboard switch the devices you can tap in it (interactive), as the Doshy app does.
- The generator and the committed files hold no state values, no tokens and no addresses of your Home Assistant.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| "Custom element doesn't exist: doshy-..." | The Doshy integration is not loaded or the page is stale: update it in HACS, restart Home Assistant, hard reload the browser (or clear the app cache in the companion app) |
| A card says an option is wrong | Home Assistant is older than the card or you edited the card: the message names the key |
| A card is empty or "Unavailable" | The entity is missing or offline: the cards show it calmly; remove the card or regenerate |
| The Homelab view is missing, or `make-dashboard: the config requires a Homelab view` | The registry has no devices (Home Assistant answered the areas only: the token may not read the device registry) or the home has no Proxmox, TrueNAS, UniFi or SLZB devices. Use a token that may read the registries (an admin token), then generate again |
| A guest is under Cluster | The registry's two Proxmox config entries disagree on its host: name it in `homelab.guestHost` |
| `make-dashboard: could not read ... /api/ha/states` | The Doshy server is not running, or it cannot reach Home Assistant: open Doshy first and check it shows live data |
| A room button or the Home chip opens nothing | The dashboard is not at `/doshy-home`: set `dashboardPath` in the config to its address and generate again |
| The 3D card says Doshy did not answer | See [lovelace-card.md](lovelace-card.md): the add-on, https and mixed content |
| The 3D room card shows the whole house | The plan has no room of that name: fix `planRooms` (the name is the room's name in Doshy) |
| A room has no 3D card | It has no entry in `planRooms`, or `cards3d` is off |
| The Homelab rack card shows the whole house | The plan has no rack: add one in Doshy ([rack-manager.md](rack-manager.md)). A name that matches no rack shows the first rack, so check `homelab.rackView` |
| The Homelab view has no rack card | `cards3d` is off, or the registry shows no rack light or UPS and `homelab.rackView` is not set |
| An entity is in the wrong room | Home Assistant has it in another area (check the entity and its device), or add it to `assign` |
| Charts say there is no history | The recorder does not keep that entity, or it is new |

## What was checked, and what was not

- `scripts/make-dashboard.test.mjs`: the YAML writer and reader agree; the home is grouped by role and area; the views are Home, a view per room by the slug of its area, then the house views; a room never takes a house view's path; rooms can be merged and renamed; the 3D cards (one per view, a room only when the plan has it, none when switched off); every navigation action opens a view of the dashboard; a room holds what its area holds and nothing of another; Maintenance names the room; no dashboard names an entity that is not in the input; empty and one light homes; the Look option; the command line.
- `test/features/lovelace/dashboard-yaml.test.ts`: the committed `home.yaml` and the output for a made up home pass the real card validators of the Doshy cards (every option, choice and element name), every card type is known, `grid_options` and `visibility` are well formed, every navigation path is a view, every 3D card asks for `3d`, `room:<name>` or `rack[:<name>]` in a ratio, interactive, and waits for a tap on a phone, no view has more than one 3D card, the tab bar order, the 3D room of each view is the one `planRooms` names and the Homelab one is the rack, and every entity id is in `test/fixtures/dashboard-home-ids.json` (the ids the dashboard uses, taken from the live states of the home it was built from; ids only). The Homelab view of the committed file holds the services cards, the gauge, chart and bar cards, no camera and no `button.` entity, and Home opens it; a made up homelab (Proxmox twins, TrueNAS, UniFi, SLZB, UPS) makes a dashboard that passes the same rules.
- `scripts/make-dashboard-homelab.test.mjs`: the Homelab view from a fixture of a real homelab's ids (`test/fixtures/dashboard-synthetic-homelab.json`: platforms, devices and names, no values): guests under their host, one set of every twin, Cluster, never a button or a camera, the TrueNAS cards, the status strip, the UPS only when it exists, the Homelab button of Home, the Homelab label in Maintenance, the cameras switch, and the refusal when the registry has no devices.
- `scripts/doshy-card.test.mjs`: the `lazy` option of the 3D card, and the `rack`, `rack:<name>` and `panel` options (name rules, no extra parameters smuggled in a name).
- `DOSHY_BROWSER_TESTS=1 node --test scripts/lovelace-dashboard-browser.test.mjs`: every view of the dashboard on the fake Lovelace page (`scripts/lovelace-fake/dashboard.html`) at 390, 800, 1024, 1366 and 1920 px, dark and light, with the real card bundle: no console errors, no empty card, no horizontal overflow, no card wider than its section. `node scripts/lovelace-dashboard-shots.mjs --out docs/lovelace-dashboard/shots --views home,office --sizes 390x844,1366x768` makes the screenshots above.
- `node scripts/lovelace-fake/phone-audit.mjs --dashboard --widths 320,360,390,430`: the phone audit ([lovelace-cards.md](lovelace-cards.md#phone-audit)) on every view of the dashboard: text cut off or covering other text, a control cut off by a fixed row height, tap targets under 44 px, text under 11 px. No high or medium finding.
- Not checked: Home Assistant's own cards (drawn as placeholders), the 3D cards (a labelled box on the fake page: the real frame needs Doshy, and has not been run in a real Home Assistant), the real sections layout (the page imitates it: 56 px rows, 8 px gaps, 12 column sections, columns at least 320 px), heading badges (the page draws them as chips; Home Assistant lays them out itself), real icons, real history, the sidebar, and a real Raspberry Pi display.
