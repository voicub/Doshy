# A Doshy dashboard for Home Assistant

A complete, responsive, **native Home Assistant dashboard**: a Lovelace sections dashboard that lives in Home Assistant's own dashboard system (Settings > Dashboards, the sidebar, the raw configuration editor), not a page of the Doshy app. It has eight views built from the [Doshy cards](lovelace-cards.md) and Home Assistant's own cards, in the quiet Atelier look ([visual-direction.md](visual-direction.md): warm ink and parchment, one brass accent). It runs on a phone, a wall tablet or a Raspberry Pi screen and a big desktop monitor. The file is made by a generator from the entities of your home, so it names only what you have, and you can make it again after adding devices.

- Dashboard: [home.yaml](lovelace-dashboard/home.yaml) to paste into the raw configuration editor, and [home.json](lovelace-dashboard/home.json), the same dashboard as the configuration object Home Assistant's `lovelace/config/save` command takes (`{ "title": ..., "views": [...] }`). Both were made for the home they were built from; yours will differ: see [Make it for your home](#make-it-for-your-home).
- Generator: `scripts/make-dashboard.mjs` (no dependencies), settings in [docs/lovelace-dashboard/dashboard.config.json](lovelace-dashboard/dashboard.config.json)

## What it looks like

These are renders of the real Doshy cards on the [fake Lovelace page](lovelace-cards.md#verifying-without-home-assistant) with made up values, not screenshots of Home Assistant. Home Assistant's own cards (alarm panel, map, cameras, lists, logbook) cannot run there and show as dashed boxes with the card's name; everything else is the real card.

| Phone, 390 px | Wall tablet, 1024x600 |
| --- | --- |
| ![Home on a phone](lovelace-dashboard/shots/home-390x844-dark.webp) | ![Kiosk view on a tablet](lovelace-dashboard/shots/kiosk-1024x600-dark.webp) |

![Home on a desktop, dark](lovelace-dashboard/shots/home-1366x768-dark.webp)

![Home on a desktop, light](lovelace-dashboard/shots/home-1366x768-light.webp)

| Rooms | Climate and energy |
| --- | --- |
| ![Rooms](lovelace-dashboard/shots/rooms-1366x768-dark.webp) | ![Climate and energy](lovelace-dashboard/shots/climate-1366x768-dark.webp) |

| People (health values are hidden until tapped, by design) | Security |
| --- | --- |
| ![People](lovelace-dashboard/shots/people-1366x768-dark.webp) | ![Security](lovelace-dashboard/shots/security-1366x768-dark.webp) |

## The views

One idea per section. Every view is a `type: sections` view.

| View | What it shows |
| --- | --- |
| **Home** (`home`) | Badges for people, weather, alarm and leaks. Greeting with status chips and the weather, scenes and six quick actions (a light per room, the fan, all lights off), the thermostat and the indoor temperature, power now (a flow diagram on big screens), the lights as glowing orbs, what needs attention, the people. |
| **Rooms** (`rooms`) | One section per room (areas of Home Assistant that hold something): a room card with its lights, scenes, temperature, humidity and presence, a fan and light button pair when the room has a fan (the fan icon spins while it runs), the washing machine as a progress gauge and a state. |
| **Climate and energy** (`climate`) | The thermostat, indoor and outdoor readings, every room's temperature and humidity with comfort colours, an hour by weekday heatmap and a chart of the rooms, power now, who uses the power, energy per day. |
| **Security** (`security`) | The alarm panel, open doors and windows as a timeline (a plain list on phones), presence, the cameras (a still picture, live view only when you tap), the logbook. |
| **Media** (`media`) | Every player in one list, a player card for each one that is playing or paused, scenes and scripts to start something. |
| **People** (`people`) | Who is home, health rings per person (values hidden), a week of presence, a map. |
| **Maintenance** (`maintenance`) | Updates available, low batteries (and a ranking of all of them), leaks and the washing machine, automations, to do lists, notices. |
| **Kiosk** (`kiosk`) | A wall display: a big clock, weather, people, the thermostat, power as a ring, six big buttons, scenes, one rotating alert. Few cards, large targets, nothing to drag; on an 800x480 screen the third section sits under the first two, so it scrolls once. |

Cards in the committed file: 66 Doshy cards of 24 kinds (hero, weather, scenes, quick, climate, stat, power-now, energy-flow, energy-bars, lights, room, button, gauge, sensors, sparkline, heatmap, chart, bar, timeline, people, health, media, ticker, clock) and 18 built-in cards of 10 kinds (alarm-panel, entities, entity-filter, glance, tile, markdown, picture-entity, logbook, map, todo-list) besides the headings. Nothing needs a card that is not installed: no card_mod, mushroom, button-card, mini-graph-card, apexcharts or auto-entities. The update and battery lists use the built-in `entity-filter` card with explicit entity ids.

## Install

1. Install the Doshy integration with HACS and set it up ([home-assistant.md](home-assistant.md)), restart Home Assistant, and hard reload the browser. The integration loads the Doshy cards on every dashboard (`/doshy-card/cards/doshy-cards.js` and the 3D card); there is no resource to add.
2. **Settings > Dashboards > Add dashboard > New dashboard from scratch**, give it a name, open it.
3. Top right, **three dots > Edit dashboard > three dots > Raw configuration editor**, select everything, paste the content of `home.yaml`, **Save**. (Through the websocket API: create the dashboard with `lovelace/dashboards/create`, then send `home.json` with `lovelace/config/save` and the dashboard's `url_path`; it is stored as it is, and the frontend checks the cards when it draws them.)
4. Or, for a dashboard kept as a file (YAML mode), copy `home.yaml` next to your configuration and register it under `lovelace: dashboards:` with `mode: yaml` and `filename:`.

Prerequisites:

| Needed | For |
| --- | --- |
| Home Assistant 2026.4 or newer (what the integration asks for) | sections views, `heading` and `entity` badges, `grid_options`, screen conditions |
| The Doshy integration from HACS | every `custom:doshy-*` card |
| The recorder | charts, sparklines, heatmaps, timelines, trends |
| The Doshy add-on (optional) | the 3D home card (see below) |
| The Energy dashboard set up (optional) | the generator then adds Home Assistant's own energy cards to Climate and energy; without it the dashboard uses your own power and energy sensors |
| card_mod (optional) | nothing here uses it; see [lovelace-cards.md](lovelace-cards.md#customizing-from-outside-card_mod-parts-css-variables) if you want to restyle |

### The 3D home card (optional)

`node scripts/make-dashboard.mjs --with-3d` adds the iframe card `custom:doshy-card` to the Home view (big screens only). It shows Doshy's 3D home, so it needs Doshy itself: with the **Doshy add-on** it is reached through Home Assistant (ingress) and works over https and Nabu Casa with nothing to set; with Doshy somewhere else it needs an address the browser can open, and an https dashboard cannot show an http Doshy ([lovelace-card.md](lovelace-card.md)). It is off by default for that reason. The floor plan card (`doshy-floorplan`) is not used: it needs the plan pasted into the card, and Doshy keeps your plan in its own database, which has no export to that card.

## Make it for your home

```
node scripts/make-dashboard.mjs --url http://localhost:3001 --out docs/lovelace-dashboard/home.yaml --json docs/lovelace-dashboard/home.json
```

The dashboard does not need Doshy at all once it is in Home Assistant: the Doshy cards are Home Assistant custom cards that read `hass` directly. The generator only needs a **list of your entities**, and gets it in one of three ways:

- `--url` the address of a running Doshy server, as a read only source of entity ids (it makes GET requests of `/api/ha/states`, `/api/ha/areas`, `/api/ha/registry` and `/api/ha/energy-prefs`; it never writes to Home Assistant and never reads a state value, only ids, names, device classes, units and the registry category).
- `--file states.json`, the states as Home Assistant gives them, exported from your own Home Assistant: `hass-cli --output json state list > states.json` (the Home Assistant command line client), or the REST call `GET /api/states` with a long lived access token. Optional `--areas-file areas.json` (`{ "areas": [{ "id", "name" }], "entityArea": { "entity_id": "area_id" } }`) puts entities in rooms, and `--registry-file registry.json` (`{ "entities": [{ "id", "category", "hidden" }] }`) leaves out the settings entities; without them rooms are guessed from the names where an area is given and settings are left out by name.
- `--ids list.json`, a list of entity ids (the rest is guessed from the names).

More options: `--home <id>` (a Doshy home), `--config <file>`, `--look <preset>`, `--with-3d`, `--title <text>`, `--out <file>`; `--json <file>` also writes the dashboard as JSON (the `home.json` twin); without `--out` and `--json` it prints the YAML.

How it chooses: rooms are the Home Assistant areas that hold something (an entity with no area is placed by its name, so `ripple_livingroom_motion` goes to Living Room); a card appears only when what it needs exists (no thermostat, no climate section; no cameras, no camera section; no players, no Media view); switches that are device settings (do not disturb, child lock, UniFi rules and so on) are left out by the registry category and by name; one camera per physical camera, the medium resolution channel; occupancy sensors over motion sensors for presence. Every id in the file came from the input: the tests check that, and that the YAML reads back to the same data.

### Settings (`dashboard.config.json`)

| Key | What it does |
| --- | --- |
| `title` | The dashboard title |
| `roles` | `{ "switch.x": "fan" \| "light" \| "plug" \| "protected" }`: what a switch is. A `protected` switch (the mains, the heating relay) is never given a toggle button |
| `names` | `{ "switch.x": "Bathroom fan" }`: display names where the friendly name is not good |
| `hide` | Ids to leave out |
| `assign` | `{ "light.x": "office" }`: put an entity in an area by hand |
| `areas.order`, `areas.skip` | The order of the rooms, and areas that are not rooms (a homelab) |
| `look` | A Look preset written on every Doshy card |

The committed `home.yaml` is the generator's output for the owner's home with this file and nothing edited by hand.

## Look, styling, editing

- **One look for all cards.** The cards carry no `look`, so they follow the integration: **Settings > Devices & services > Doshy > Configure > Look of the native Lovelace cards** switches every card of every dashboard (Atelier by default). To pin one look in the file, generate with `--look aurora` (or `look` in the config): it writes `look: { preset: aurora }` on each Doshy card.
- **Per card styling** uses the cards' own `elements:` (colour, size, font, glow, animation of each part), `rules:` (style by state) and `visibility:`: see [lovelace-cards.md](lovelace-cards.md#elements-and-style-settings). The fan button is an example: a rule on the fan spins its icon and writes Running or Off.
- **Edit by hand** in the raw editor or the card editors. Regenerating writes a new file: put what you can in `dashboard.config.json` (`roles`, `names`, `hide`, `assign`, `look`) so the new file has it, and copy any card you edited from the old file.

## Responsive behaviour and its limits

What the sections view does for you: sections are columns at least about 320 px wide, so the view shows 1 column on a phone, 2 at 800 px, 3 at 1024 px and up to 4 (`max_columns: 4`) on a big screen; `dense_section_placement: true` packs the sections; `column_span: 2` makes a section two columns wide where there is room (it is clamped on a narrower screen); inside a section every card sits on a 12 column grid by its `grid_options` (`columns`, and `rows`).

What this dashboard adds:

- **`rows: auto`** on every Doshy card unless it has a fixed shape (the weather, the thermostat dial, charts): a card with a fixed number of rows is cut off when its content is taller, and how tall that is depends on the width; `auto` takes the card's own height.
- **Screen conditions** (`visibility` with `condition: screen` and a media query) swap a dense card for a compact one: under 600 px the flow diagram, the full weather, the energy bars, the doors timeline, the people map and the battery ranking are hidden and a stat, a compact weather, a glance or nothing takes their place; their heading is hidden with them.
- **Doshy cards adapt themselves**: orbs and tiles wrap, the clock and the greeting size to the card, charts draw fewer points on a narrow card.
- **A Kiosk view** instead of a magic layout: Home Assistant cannot pick a view by screen size, so the wall tablet opens `/<dashboard path>/kiosk` (bookmark it, or set it as the default view of that device's dashboard).

What it cannot do: change which view opens by screen size; hide a whole section by width (only cards, so a section with only hidden cards would show an empty heading: the generator hides the heading with its cards); size built-in cards by their content in a way you control (they use their own heights); react to the height of the screen. Home Assistant's sidebar takes about 250 px on a desktop, so a 1366 px window shows one column fewer than the page width suggests (the render on the fake page does not draw the sidebar).

## Privacy

- **Health.** `doshy-health` is set to `hide_values: true`: the rings show dashes until someone taps Show values. That is not access control: everyone who can open the dashboard can tap it. Leave the People view out of a dashboard on a shared wall screen (or generate without people).
- **Where people are.** The map card and the person badges show locations. The map is not on phones and loads only when the People view is open.
- **Cameras.** The cards show a still picture and open the live view only on a tap. Do not put the Security view on a wall display in a public place.
- The generator and the committed files hold no state values, no tokens and no addresses of your Home Assistant.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| "Custom element doesn't exist: doshy-..." | The Doshy integration is not loaded or the page is stale: update it in HACS, restart Home Assistant, hard reload the browser (or clear the app cache in the companion app) |
| A card says an option is wrong | Home Assistant is older than the card or you edited the card: the message names the key |
| A card is empty or "Unavailable" | The entity is missing or offline: the cards show it calmly; remove the card or regenerate |
| `make-dashboard: could not read ... /api/ha/states` | The Doshy server is not running, or it cannot reach Home Assistant: open Doshy first and check it shows live data |
| The 3D card says Doshy did not answer | See [lovelace-card.md](lovelace-card.md): the add-on, https and mixed content |
| Charts say there is no history | The recorder does not keep that entity, or it is new |

## What was checked, and what was not

- `scripts/make-dashboard.test.mjs`: the YAML writer and reader agree; the home is grouped by role and area; no dashboard names an entity that is not in the input; empty and one light homes; the Look option; the command line.
- `test/features/lovelace/dashboard-yaml.test.ts`: the committed `home.yaml` and the output for a made up home pass the real card validators of the Doshy cards (every option, choice and element name), every card type is known, `grid_options` and `visibility` are well formed, and every entity id is in `test/fixtures/dashboard-home-ids.json` (the ids the dashboard uses, taken from the live states of the home it was built from; ids only).
- `DOSHY_BROWSER_TESTS=1 node --test scripts/lovelace-dashboard-browser.test.mjs`: every view of the dashboard on the fake Lovelace page (`scripts/lovelace-fake/dashboard.html`) at 390, 800, 1024, 1366 and 1920 px, dark and light, with the real card bundle: no console errors, no empty card, no horizontal overflow, no card wider than its section. `node scripts/lovelace-dashboard-shots.mjs --out docs/lovelace-dashboard/shots` makes the screenshots above.
- `node scripts/lovelace-fake/phone-audit.mjs --dashboard --widths 360,390,430`: the phone audit ([lovelace-cards.md](lovelace-cards.md#phone-audit)) on every view of the dashboard: text cut off or covering other text, a control cut off by a fixed row height, tap targets under 44 px, text under 11 px.
- Not checked: Home Assistant's own cards (drawn as placeholders), the real sections layout (the page imitates it: 56 px rows, 8 px gaps, 12 column sections, columns at least 320 px), real icons, real history, the sidebar, and a real Raspberry Pi display.
