# Mobile dashboards

A mobile dashboard is a phone-first grid of cards with live Home Assistant states and one-tap controls. No 3D, so it is quick on phones and on the Raspberry Pi display. Several can exist; each is built in the configurator. The UI says **Mobile dashboards**; code uses the prefix `mobile` (the word *dashboard* in the database and API already means a *plan*).

## Data and API

### Model (`lib/mobile.ts`, `lib/mobileCards.ts`, `lib/mobileTemplates.ts`)

Pure modules shared by the server, the viewer and the configurator. Everything read or sent goes through the cleaners in `lib/mobile.ts`, so an old or hand-edited row can never break a screen.

| field | meaning |
|---|---|
| `name` | 1-60 characters; not unique (a copy is named "<name> copy", made unique) |
| `icon` | an id of the plan icon set (`house` by default) |
| `columns` | 1 to 4; a card spans `min(size, columns)` columns (`cardSpan`), the saved size is never rewritten |
| `planId` | the plan whose rooms and scenes the cards may use; null = Home Assistant areas only. A deleted plan counts as unlinked until it is back |
| `haConnection` | the home this dashboard shows (null = main home) |
| `accent`, `density` | optional look: `''` or one of 6 accent names; `comfortable` or `compact` |
| `view` | `cards` (default), `table` or `both`: what the viewer offers. `both` shows a Cards / Table switch; the table is one flat, sortable list of every entity on the cards |
| `cards` | at most 40; each `{ id, kind, title?, size, entities?, roomIds?, options? }` |

Card kinds: `rooms lights climate covers scenes people cameras media sensors energy weather entities table shortcuts note`. The registry `MOBILE_CARDS` says, per kind, the label and plain-word hint, icon, default and allowed sizes, what it needs (`entities` with entity `domains`, `room`, `links`, `none`), what an empty pick means (`emptyMeans`: "all your lights") and its few options (toggle, select, number, text). Unknown kinds, options and values are dropped; entity lists keep at most 60 entries (`light.kitchen` shape only), room lists 60. The **Table** card lists its entities (none = all sensors of the linked plan or area) with options `colState`, `colRoom` (default on), `colChanged`, `valueOnly` (toggles), `sort` (`name|state|room|changed`) and `density` (`comfortable|compact`). The **Weather** card has `forecast` (`none|daily|hourly|both`, default `daily`), `days` (3 to 7, default 5) and `detail` (wind, humidity, pressure, UV; default on). A **Shortcuts** card keeps its targets in `roomIds` as tokens: `home`, `map`, `room:<id>`, `mobile:<id>` (`parseShortcut`). A **Note** keeps its text in `options.text`.

Templates (`blank overview lights rooms climate security sensors-table`; the overview has a sensor table and offers both views, `sensors-table` opens as a table) pick kinds, sizes and order; cards without entities follow "everything of that kind", so a template needs no knowledge of the home. With a linked plan, the Rooms card lists the plan's rooms by id.

### Storage

Table `mobile_dashboards` (migration 7, [database.md](database.md)): plain columns for what lists need, the cards and look in `config` JSON. `rev` starts at 1 and moves only when a save really changes something. Deleting is soft for a week (undo, purged by the daily tick like plans). It is part of the database file, so backups and "export everything" include it. Guest links serve one plan's own data and never read this table; a guest-only copy (`DOSHY_GUEST_ONLY=1`) answers 404 to these routes.

### Routes

All through `lib/db/http.ts` `api()`: same-origin check, rate limit, the `X-Housey-Test` throwaway database in development.

| route | |
|---|---|
| `GET /api/db/mobile` | `{ dashboards: [{ id, name, icon, sort, rev, updatedAt, cards }] }` (`cards` = how many) in the owner's order |
| `POST /api/db/mobile` | `{ name?, template?, planId?, haConnection? }` -> 201 `{ dashboard }`; 409 `too_many` (24) |
| `GET /api/db/mobile/<id>` | `{ dashboard }` with its cards; 404 |
| `PUT /api/db/mobile/<id>` | `{ baseRev, name?, icon?, columns?, planId?, haConnection?, accent?, density?, view?, cards? }` -> `{ dashboard }`. A stale `baseRev` writes nothing and answers 409 `{ error, code: "conflict", server: dashboard }`. A save that changes nothing keeps the revision |
| `DELETE /api/db/mobile/<id>` | body `{ confirm: true }` -> `{ ok: true, undoId }` |
| `POST /api/db/mobile/<id>/undelete` | within 7 days -> `{ dashboard }`; 410 `gone` after |
| `POST /api/db/mobile/<id>/duplicate` | 201 `{ dashboard }` |
| `PUT /api/db/mobile/order` | `{ ids }`: those first, the others follow |
| `GET /api/index` | for Home Assistant's integration: `{ app: "doshy", version, mobile: [{ id, name, icon }], plans: [{ id, name, icon }], defaultPlanId }`. Names and icons only; works without an Origin header (a browser on another site is still refused) |

### Browser side

`lib/mobileApi.ts` mirrors `lib/dbApi.ts` (same `NetError` / `ApiError`; a stale save throws `MobileConflict` carrying `current`). `lib/mobileStore.ts` (`useMobile`) holds the list and the open dashboard as a **draft**: `edit(patch)` changes it at once and saves it 600 ms later on top of the last confirmed revision; `status` is `idle | saving | saved | conflict | error`; on `conflict` `reloadAfterConflict()` takes the server's copy; `undo()` / `redo()` (`lib/mobileHistory.ts`, 50 steps, typing in one field is one step); `flush()` saves now (also on page hide). The list is not split per home: each dashboard names its own home.

### Verified / not verified

Verified: unit tests (`lib/mobile.test.ts`, `lib/db/mobile.test.ts`, migration 7 on a real-shaped schema-6 file with the automatic safety copy), and the routes by hand against a throwaway database. Not verified here: a real phone, a real Pi, Home Assistant's sidebar.

## Configurator

The configurator is a full-screen overlay inside Doshy (`components/ui/MobileConfig*.tsx`, `mobileConfig.css`), loaded the first time it opens. It is opened from the dock (**Mobile**, in the compact menu under More), the Plans manager (**Mobile dashboards**), the command palette (*Mobile dashboards*, *New mobile dashboard*, and one *Edit mobile dashboard: name* row per dashboard), the viewer's pencil (`/m/<id>?edit=1`), or in code with `useMobileConfigUi.getState().show({ do: "list" | "new" | "edit", id })`. It never opens on a guest link.

- **List.** A card per dashboard with its icon, name, number of cards and when it was edited; **Edit**, **Open** (the viewer in a new tab) and under **More**: link and Add to Home Screen, **Duplicate**, **Move up / down**, **Delete**. Delete asks first, then **Undo** stays for 10 seconds (`undelete`, valid for a week on the server). **New mobile dashboard** asks for a template (blank, overview, lights, rooms, climate, security), a name and where rooms come from (a plan or Home Assistant areas); **Create and edit** opens it.
- **Editor.** Three tabs. **Cards**: the cards in order, reordered by dragging the grip (mouse) or by **Move up / Move down** (keyboard and touch: native drag and drop does not start from a finger), **Add a card** (the kinds with a plain-word line each), a row opens that card's settings: title (empty = the kind's name), width, the entities (a search over the kinds of entity that card can show, up to 60), rooms or areas, shortcut buttons, the kind's own options (drawn from the registry, so the **Table** card's column, sort and density choices and the **Weather** card's forecast, days and detail choices need no special code), **Duplicate card**, **Remove card**. **Settings**: name, icon, columns 1 to 4, the plan the rooms come from, **Show as** (Cards, Table, or Both with a switch; the viewer's `view`), accent colour (7 presets; the first is the theme's own) and density (comfortable or compact). **On your phone**: the `/m/<id>` link with Copy and the Add to Home Screen steps.
- **Preview.** The right-hand phone frame draws the **draft** with the viewer's own `MobileGrid` (`components/mobile`), so it cannot drift from the real thing. It is live for reading and inert for acting (`preview`): nothing is sent to Home Assistant and nothing opens. Tapping a card selects it for editing.
- **Saving.** Every edit goes through `useMobile.edit` (see above): the **Saved / Saving... / Conflict / Not saved** badge shows the state, **Undo** and **Redo** (also Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z outside text boxes) step through the draft. If another device saved first the editor says so and **Reload their version** takes theirs. Closing the editor sends what is pending; the draft stays in the store for the viewer behind it.
- **Small screens.** On a phone or the 800x480 display (`html:not([data-vp="regular"])`) the editor is full screen and shows one pane at a time: **Preview** and **Edit** switch. Controls are 44 px. There is no animation of its own, so Eco and reduced motion look the same. Escape goes back one level, then closes.
- **Table and weather.** The **Table** card takes any kind of device: its picker has a "Kind of device" filter, and nothing picked shows all your sensors. A width wider than the dashboard's columns shows as **Full** (the widest size stays stored, so it stays full if you add columns).
- **Words, not codes.** Numbers in a card's row such as `2/3` mean "takes 2 of 3 columns"; an empty pick says what it shows ("Shows all your lights").

Pure parts with tests: `lib/mobileConfigText.ts` (a card row's wording, ordered ticking, the shortcut targets including links whose target is gone). Not verified here: dragging with a real finger, a real phone, the Add to Home Screen steps on iOS or Android.

## Viewer (`/m/<id>`)

The page that shows a dashboard: no 3D, no dock, the cards with live Home Assistant states. Code: `app/m/[id]/page.tsx` (server: metadata and the per-dashboard manifest), `components/mobile/**` (client), pure helpers in `lib/mobileView.ts`, `lib/mobileTable.ts`, `lib/homeLink.ts` (tested).

**Addresses.** `/m/<id>` standalone (header with the name: a tap opens the other dashboards, the 3D home, the map, refresh; a pencil opens the configurator). `/m/<id>?embed=1` is only the cards (Home Assistant's sidebar iframe); shortcuts inside stay embedded. `/m/<id>?edit=1` opens the configurator once and removes the parameter. `/m/<id>/manifest.webmanifest` makes "Add to Home Screen" install that dashboard (its own name, it opens on `/m/<id>`; a dashboard that does not exist yet installs as "Doshy"). Missing or deleted: a plain "This dashboard is gone" page. `/m/...` is blocked in `DOSHY_GUEST_ONLY` mode like every owner page.

**Data.** States come from the shared store, polled every 3 s while visible (the same poll as the 3D home). The dashboard is read again every 15 s, so a change in the configurator or on another phone appears by itself. `MobileDashboard.haConnection` names the Home Assistant the page asks (`pinHome` in `lib/haHome.ts`: the plan on screen no longer decides it). The page keeps its plan copy in `sessionStorage` and sends nothing to the server (`lib/localCopy.ts`, like `?embed=1`). A linked plan is read from its saved server copy (`useLinkedPlan`), whichever plan this device shows in 3D; without one the cards follow Home Assistant's areas.

**Cards** (`components/mobile/cards/*`). A card with nothing picked follows "everything of its kind", at most 40 (`cardEntities`). Tiles per row fit the card's width (140 px minimum, 200 px for pictures). Tap = the obvious action (switch, open or close, run); a long press or the `...` button opens the existing device, thermostat, player or camera card; the Map is the existing Map screen. Every write goes through `components/mobile/mobileActions.ts` (`assertLive`, the `/api/ha/service` allowlist); a failure shows for 5 s at the top. Rooms: temperature and humidity come from the room's own sensors, else the first air sensor of the room (chips, freezers, boilers and the like are skipped by name). Doshy scenes of the linked plan run through the same runner as the 3D home. Cameras fetch a picture only while the page is visible and are a still placeholder in the preview. Shortcuts: `room:<id>` opens `/?plan=<id>&room=<id>` (`components/OpenRoom.tsx` isolates the room once the plan is shown, then removes the parameter).

**Weather card.** A hero: a sky drawn with CSS (sun glow, stars, drifting clouds, rain, snow, fog, wind, a lightning flash; `lib/mobileView.ts weatherMood`, `WeatherBackdrop.tsx`), the temperature in large numerals, "feels like", measured details (wind and gusts, humidity, pressure, UV, visibility, rain chance; only what the source reports), an hourly strip and daily rows with a range bar. Options: forecast none, daily, hourly or both, days 3-7, details. Forecasts come from `GET /api/ha/weather` (`lib/weatherClient.ts`, cached 5 min per entity, never polled faster than every 10 min); a source without that kind of forecast says so in a sentence. The extra attributes (`apparent_temperature`, `uv_index`, `visibility`, `dew_point`, gusts and units) are in the attribute whitelist (`lib/server/haAttributes.ts`).

**Table view.** `view` of the dashboard: `cards`, `table`, or `both` (a Cards | Table switch above the content, also in the configurator's preview). The Table card shows the devices of its own entities, rooms or, with nothing picked, every sensor. The dashboard-wide table lists every device of every entity-bearing card once, grouped by room. Search (every word must match name, room, state or id), sort by name, state (numbers as numbers), room or last changed, group by room, a column chooser (state, room, last changed), sticky headers, 44 px rows, a sideways scroll hint. Only 60 rows are drawn; "Show 50 more" adds the next. A row does what the device's tile does (`tapFor`).

**Look.** `mobile.css` (layout), `mobileLook.css` (the style), `mobileWeather.css`, `mobileTable.css`. A hero with a greeting for the time of day, who is home and the weather; a gradient mesh behind the page tied to the dashboard's accent, the weather and the time of day; glass cards in a bento grid (`grid-auto-flow: dense`, a card's size is its column span); big numerals for readings; a neon rim and bloom on what is on; sliders with a filled track; a position bar on covers that moves with them. Accent presets re-point `--mv-a` (theme tokens; orange, pink and violet are mixes of the status tokens); density `compact` tightens the grid. All colours are theme tokens except the sky itself (atmosphere).

**Motion and cost.** Animation, glow transitions, springs, blur and the entrance of cards only run at Balanced, Detailed and Ultra (`data-motion`, `useMotion`). Eco (`html[data-lite]`) and Light draw the same picture still, with no blur; `prefers-reduced-motion` removes all of it. Only transform and opacity are animated.

**Verified** (headless Chromium, throwaway database, writes blocked): 390x844, 800x480 and 1440x900 screenshots of the dashboards with every card kind, long press and the device card, the thermostat stepper (one debounced request), scenes, the map, `?embed=1`, `?edit=1`, a missing dashboard, the camera path (with a faked picture: every real camera is unavailable), `/?plan=1&room=<id>`, the weather card with mocked states for rain, storm at night, snow at night, partly cloudy in the light theme and a mocked forecast, and with the real forecast route in the configurator preview, Eco and Balanced, the table in both the page and the card. **Not verified:** a real phone or Raspberry Pi (frame rates), "Add to Home Screen", the Home Assistant sidebar panel, a second Home Assistant (`haConnection`), the thermostat, scene and switch writes against a real Home Assistant (blocked by design), screen readers (labels and roles are in place).
**Limits:** the sky colours are not themed; a 4-column dashboard on a small phone makes narrow cards (tiles stack by width); the dashboard-wide table is not virtualised beyond the 60-row pages; the viewer does not remember the Cards | Table choice.
