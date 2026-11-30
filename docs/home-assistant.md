# Home Assistant

One repository, `https://github.com/voicub/Doshy`, offers Doshy to Home Assistant in two ways. They work together:

| | What it is | Gives you |
|---|---|---|
| **Add-on** (`repository.yaml`, `doshy/`) | The Doshy server in a container that the Supervisor runs | Doshy itself, with no token to create, **a Doshy entry in the sidebar through Home Assistant's ingress** (over https and Nabu Casa too, behind Home Assistant's login), and port 3000 for direct access |
| **Integration** (`hacs.json`, `custom_components/doshy/`) | Installed with HACS | A **Doshy entry in the sidebar** that shows Doshy inside Home Assistant, optionally **one more entry per Doshy dashboard** (your mobile dashboards and 3D homes), and a **Doshy card** for dashboards ([lovelace-card.md](lovelace-card.md)). With the add-on all of them open Doshy through Home Assistant's ingress automatically, so they work over https too |

HACS cannot install add-ons, so the add-on comes from the add-on store and the HACS integration from HACS. **With the add-on you do not need the integration for the main sidebar entry**: the add-on has its own (see A). You do want it for the dashboard card and the per-dashboard entries, and with the add-on it uses ingress for them with no setup (see B). Without Supervisor (Container or Core installs) run Doshy with Docker (C below) and use the integration for the sidebar.

## A. Add-on (Home Assistant OS or Supervised)

1. **Settings > Add-ons > Add-on store**, menu **⋮ > Repositories**, paste `https://github.com/voicub/Doshy`, **Add**.
2. Open **Doshy** in the store, **Install**, **Start**. A **Doshy** entry (house icon) appears in the sidebar; **Open Web UI** opens the same. If the entry is not there: the add-on page has **Show in sidebar**. Direct access stays at `http://<home assistant host>:3000` (kiosk tablets, guest links behind a reverse proxy).
3. Optional: **Configuration** tab (Sketchfab token, dawn curtain automation, your own satellite tiles). Restart the add-on after changing options.

The add-on reaches Home Assistant through the Supervisor (`http://supervisor/core`, with the add-on's own token); `ha_url` and `ha_token` are only for a Home Assistant somewhere else. Data (database, backups, imported models) lives in the add-on's `/data`, which Home Assistant backups include.

### Open from the sidebar (ingress)

The add-on uses Home Assistant's **ingress**, like Zigbee2MQTT and most add-ons with a web page: the browser talks to Home Assistant at `/api/hassio_ingress/<token>/...` (the token is different on every installation), Home Assistant checks the login and the Supervisor forwards the request to the add-on. So there is no port to open, no reverse proxy and no second login, it works wherever Home Assistant works (https, Nabu Casa, the companion apps), and Home Assistant's own sign-in protects it. Every Home Assistant user may open it (`panel_admin: false`, like the HACS panel; port 3000 has no login at all).

Home Assistant removes the prefix before the add-on sees the request, but the page it serves has to work **under** the prefix, and Next.js fixes its base path when it is built, so the add-on cannot be built for one token. Instead a small server in the add-on's container (`scripts/ingress-server.mjs`, started next to Doshy by `docker-entrypoint.sh`, listening on port 8099 for the Supervisor only) passes every request to Doshy and changes only what has to change. Its pieces, one file each:

| What | Where | What it does |
|---|---|---|
| Pages and manifests | `scripts/ingress-rewrite.mjs` | Puts the prefix on the files a page names (`/_next/...`, icons, the manifest, links), on the page's inline data, on `Link`, `Location` and cookie paths, and puts the script below first in `<head>`. |
| The script in the page | `scripts/ingress-shim.mjs` | Prefixes what the app builds at run time as `/api/...`: `fetch`, `XMLHttpRequest`, `EventSource`, `WebSocket`, workers, images and scripts, links, `history`, `window.open`. Tells Turbopack where its chunks are (`TURBOPACK_CHUNK_BASE_PATH`), and publishes the prefix as `window.__DOSHY_BASE__`. |
| The app | `src/core/utils/base-path.utils.ts` | The few places a script cannot reach: `location.assign` and CSS `url(/...)` use `withBase`; a path read from `location.pathname` uses `appPathname`. |
| Uploads, downloads, live streams | `scripts/ingress-server.mjs` | Streamed in both directions (no size limit of its own: a 750 MB backup goes through), event streams are not buffered, WebSocket upgrades are piped. `ingress_stream: true` in `doshy/config.yaml` makes the Supervisor stream POST bodies instead of refusing more than 16 MB. |

Nothing changes for port 3000, Docker, `npm run dev` or any request that does not come through ingress: those never see the front server (for a request without `X-Ingress-Path` it is a plain proxy), so the pages are byte for byte the same.

What is different inside the sidebar:

- **No offline copy.** The service worker ([offline.md](offline.md)) is off inside ingress (its rules name root paths, and Home Assistant's own page owns the origin's worker). Use the direct address for a kiosk that has to survive Wi-Fi drops.
- **Guest links cannot be made from the sidebar.** A guest would be asked to sign in to Home Assistant: make guest links from the direct address (or your reverse proxy), see [sharing.md](sharing.md). Doshy says so when you try.
- **"Link to this dashboard"** (Mobile dashboards) and **Copy plan link** give addresses on your Home Assistant, which need a Home Assistant login. For a phone's home screen open the dashboard from the Home Assistant app or use the direct address.
- Saving, backups, imports and uploads work as on port 3000. A same-origin browser request is accepted even behind a proxy that changes the `Host` header.

### Doshy tells the integration where it is served

In the add-on, `GET /api/index` (the list the integration already reads, see B) also carries `"ingress": "/api/hassio_ingress/<token>"` and `"addonSlug": "<slug>"`. Doshy asks the Supervisor for them (`src/core/services/supervisor/`: `GET http://supervisor/addons/self/info` with the add-on's own token, `data.ingress_url` and `data.slug`; 1.5 second limit, kept after the first success, asked again no sooner than 30 seconds after a failure, so `/api/index` never waits long for it). The fields are absent outside the add-on, when the add-on has no ingress, when the Supervisor does not answer, and in guest-only mode (where `/api/index` is 404). The path is not a secret that opens anything: the Supervisor refuses every ingress request without a valid `ingress_session` cookie, which only a logged-in Home Assistant user gets (see B, "The ingress session").

### Trying ingress without Home Assistant

`scripts/ingress-simulator.mjs` stands in for Home Assistant and the Supervisor: it serves `/api/hassio_ingress/<token>/...` by removing the prefix and adding `X-Ingress-Path` and `X-Forwarded-*` like they do, shows the app in an iframe at `/`, answers **404 to every other path** and logs each request as a JSON line, so any URL that forgot the prefix shows up as `"kind":"leak"`. With a production build (`HOUSEY_STANDALONE=1 npm run build`, then in `.next/standalone` with `public` and `.next/static` copied in):

```bash
DOSHY_INGRESS=1 DOSHY_INGRESS_ALLOW_ANY=1 DOSHY_INGRESS_PORT=3202 PORT=3200 HOUSEY_DB_PATH=/tmp/x.db node --import ./scripts/ingress-start.mjs server.js
node scripts/ingress-simulator.mjs --port 3201 --target 127.0.0.1:3202 --log /tmp/ingress.ndjson
```

Open `http://localhost:3201/`. `DOSHY_INGRESS_ALLOW_ANY=1` lifts the rule that only the Supervisor (`172.30.32.2`) may connect to the ingress port; never set it in a real add-on.

With `--sessions` the simulator also plays the parts of Home Assistant core and the Supervisor that the integration depends on (`scripts/ingress-simulator-ha.mjs`, copied from their sources): an ingress path answers `401: Unauthorized` unless the request carries an `ingress_session` cookie made by the websocket commands the real frontend uses (`POST /__sim/ws` stands in for `hass.callWS`; `--ha new|old` picks the dedicated commands or the older generic `supervisor/api` route, `--user admin|user` the account, `--session-ms` the lifetime), `/dashboard?cards=[...]` is a fake Lovelace page that loads the real `doshy-card.js` with a fake `hass` (add `&ingress=0` for an integration answer without ingress, `&refuse=1` for a Home Assistant that refuses sessions), `/panel?url=...` is a fake iframe panel (sandboxed like Home Assistant's), and `--supervisor-port` runs a fake Supervisor for `/addons/self/info`. For https (the cookie is `Secure`) give `--cert` and `--key` (a self-signed pair; start a private Chrome with `--ignore-certificate-errors`). The Doshy server then needs `SUPERVISOR_TOKEN=<the --supervisor-token>` and `DOSHY_SUPERVISOR_URL=http://127.0.0.1:<supervisor port>` (the second variable exists for this simulator only).

## B. Sidebar panel (HACS)

Needed without the add-on (Docker, Container or Core installs, or Doshy on another machine) for the sidebar entry. With the add-on you already have the sidebar entry (A), and the integration adds the dashboard card and the per-dashboard entries, which open Doshy through Home Assistant on their own (see "With the add-on" below).

1. In HACS: **⋮ > Custom repositories**, URL `https://github.com/voicub/Doshy`, category **Integration**, **Add**.
2. Download **Doshy** and restart Home Assistant. Needs Home Assistant 2026.4 or newer.
3. **Settings > Devices & services > Add integration > Doshy.** Enter the address of Doshy (default `http://homeassistant.local:3000`). Home Assistant checks that it answers there.
4. **Configure** on the entry is the configurator: **The main Doshy entry** sets the sidebar title, icon, whether it shows in the sidebar, and whether only administrators see it; **Choose which dashboards get a sidebar entry** is described below. **Reconfigure** changes the address.

The integration registers a sidebar panel (Home Assistant's built-in `iframe` panel, at `/doshy`) and removes it on unload. It also serves the `doshy-card` Lovelace card and adds it to every dashboard (see [lovelace-card.md](lovelace-card.md): add a card, choose **Doshy**). It has no entities and no background work.

### With the add-on: ingress, automatically

The integration always talks to Doshy at the address you entered (that is what it asks for `/api/index`, from Home Assistant's side, and an `http` address is fine for that). What it hands to the **browser** is different when Doshy is the add-on: it learns the add-on's ingress path from `/api/index` (A above) and then opens **the main Doshy entry, the per-dashboard entries and the card** at `/api/hassio_ingress/<token>/...`, on Home Assistant's own address. That is the same origin as the page, so there is no mixed content over https or Nabu Casa, no port to open and no proxy, and nothing to configure. The rules:

- **Automatic.** The first answer of Doshy that carries the ingress path switches the panels over (each is replaced in place with the same address `/doshy`, `/doshy-m<id>`, `/doshy-p<id>`; none is removed and added again). The path is kept (Home Assistant storage, `.storage/doshy.ingress`, with the Doshy address it was seen at) so the next start registers the right panels at once. It is dropped after two answers in a row without it, so a Supervisor that was not ready for one answer does not flip the panels.
- **Switch.** **Configure > The main Doshy entry > Open Doshy through Home Assistant when it runs as an add-on** (default on). Off: everything uses the address you entered, as before. It changes nothing for a Doshy that is not an add-on, which has no ingress path.
- **Not an add-on, or no ingress answer:** exactly as before. The browser uses the address you entered, and an https Home Assistant shows the mixed content message (below).
- **Two entries.** The add-on has its own **Doshy** sidebar entry and so does the integration's main panel. Keep one: in **Configure > The main Doshy entry** switch **Show in the sidebar** off (the panel stays reachable at `/doshy`), or hide the add-on's entry on its page. The per-dashboard entries have no twin.
- **Cards** (`type: custom:doshy-card`) show Doshy through ingress too, see [lovelace-card.md](lovelace-card.md).

#### The ingress session

The Supervisor serves an ingress path only to a browser that holds a valid `ingress_session` cookie (path `/api/hassio_ingress/`, made by Home Assistant's frontend when it opens an add-on's own panel, never by an iframe in a card or in another panel). Read from the sources (home-assistant/frontend: ingress.ts in src/data/hassio and ha-panel-app.ts in src/panels/app; home-assistant/core: websocket_api.py and http.py in homeassistant/components/hassio; home-assistant/supervisor: ingress.py and api/ingress.py in supervisor; at the November 2026 revisions):

- A session is made over the websocket, not REST: `{ type: "supervisor/ingress/session", slug }` answers `{ session }` (any user, as long as the add-on's panel is not administrator only, which Doshy's is not: `panel_admin: false`). Home Assistant before the dedicated commands used `{ type: "supervisor/api", endpoint: "/ingress/session", method: "post" }`, which is administrator only on the newest core (the REST path `/api/hassio/ingress/session` does not exist in core). The browser then writes `ingress_session=<session>; path=/api/hassio_ingress/; SameSite=Strict` (plus `Secure` on https), from JavaScript, so it is not HttpOnly.
- A session expires 15 minutes after its last use (every proxied request and every validation extends it). Home Assistant's own panel validates every minute (`supervisor/ingress/validate_session`), creates a new session when that fails, and validates again as soon as the page is visible after sleeping.
- Without a valid cookie the answer is `401: Unauthorized` (a text page). With a valid one for an add-on that is administrator only, a user who is not an administrator gets 403.

The integration does the same, in `custom_components/doshy/www/doshy-ingress-session.js` (the rules, no DOM, tested in `scripts/doshy-ingress-session.test.mjs`) and `doshy-ingress.js` (the page side). `doshy-card.js` imports it, and Home Assistant loads `doshy-card.js` on every page, so there is one keeper per page (`window.doshyIngress`). It creates a session when a card or panel needs one (the dedicated command with the add-on's slug, then the older route on `unknown_command`), writes the cookie, validates every minute and when the page becomes visible, replaces a session that expired, retries a failed attempt with growing pauses (five tries in about eight seconds) and never throws into the page. A card waits for it before it sets the frame address. A **panel** cannot wait (Home Assistant's `iframe` panel loads its address at once), so the integration registers `/doshy-card/open.html?to=/api/hassio_ingress/<token>/...` instead: that small page gets the session from the keeper of the Home Assistant page around it, then goes to the ingress address on the same origin (`to` must be a path under `/api/hassio_ingress/<token>`, nothing else is followed). When no session can be made, the card falls back to the address you entered (and says so if that is blocked as mixed content), and the panel page says it could not get access and offers the address to try anyway.

### Your Doshy dashboards in the sidebar

Doshy has two kinds of dashboard: **mobile dashboards** (a phone-first grid of cards you build in Doshy, [mobile.md](mobile.md)) and **3D homes** (your plans, [plans.md](plans.md)). The integration can give each one an entry of its own in the Home Assistant sidebar, so a phone or tablet opens "Kids" or "Lights" with one tap.

1. **Settings > Devices & services > Doshy > Configure.**
2. **Choose which dashboards get a sidebar entry.** Home Assistant asks Doshy what it has and shows a list: tick the ones you want. Unticked ones lose their entry.
3. For each dashboard you ticked, a form asks:

   | Field | Default | Meaning |
   |---|---|---|
   | Sidebar title | the dashboard's name in Doshy | Leave empty to follow renames made in Doshy. |
   | Sidebar icon | an icon matching the Doshy icon (a house is `mdi:home`; one Home Assistant cannot match gets `mdi:view-dashboard` or `mdi:floor-plan`) | Leave empty to follow Doshy. Type or pick any Material Design icon to override. |
   | Show in the sidebar | on | Off keeps the page reachable but off the sidebar. |
   | Only for administrators | off | Hides the entry from other users. |

4. **Change the sidebar entry of one dashboard** (menu, shown once you ticked some) reopens that form alone.

What each entry opens: a mobile dashboard at `<doshy address>/m/<id>?embed=1` (no header: the Home Assistant sidebar is the switcher); a 3D home at `<doshy address>/?plan=<id>` (the whole Doshy app, pinned to that plan, like the main entry). With the add-on the address is the ingress path instead (see above). The main entry stays exactly as it was and keeps its address `/doshy`; the extra ones live at `/doshy-m<id>` and `/doshy-p<id>`. Existing installations need no change: with nothing ticked there are no extra entries.

**Staying in step.** The integration asks Doshy (`GET <doshy address>/api/index`: names and icons only, no cards, entities or secrets, and in the add-on the ingress path; five second limit) right after it loads, every 10 minutes, and when the service **`doshy.refresh_dashboards`** runs (Developer tools > Actions). A renamed or re-iconed dashboard follows, and an entry whose dashboard was deleted in Doshy disappears. Home Assistant never waits for Doshy to start: the entries are registered at once from the names it saw last, and corrected when Doshy answers. If Doshy is down, the entries stay as they are (one warning in the log per outage). Ticking a dashboard needs Doshy to answer; if it cannot, the form says so in plain words (not reachable, too old to list its dashboards, or not a Doshy).

Home Assistant keeps the sidebar order and any per-user hiding the user set; these entries are ordinary panels. Entries are not removed from the sidebar of a browser that already has the page open until it reloads.

### Mixed content: https Home Assistant and http Doshy

A browser refuses to show an `http` page inside an `https` page. If you open Home Assistant over `https` (Nabu Casa, a reverse proxy), a panel that points at an `http` address shows an error instead of Doshy. **The add-on does not have this problem: its own sidebar entry (A) goes through Home Assistant, and so do the integration's panels and card (above).** It applies to a Doshy that is not the add-on (Docker on another machine, Container and Core installs), or when the option to open Doshy through Home Assistant is off. For that Doshy, either:

- serve Doshy over `https` as well (a reverse proxy in front of port 3000, e.g. Nginx Proxy Manager or Caddy) and enter that `https://` address, or
- skip the sidebar and open Doshy directly (`http://<host>:3000`).

The address you enter must work **in your browser** as well as from Home Assistant; `homeassistant.local` works only where your device resolves it, otherwise use the IP address.

## C. Docker or Portainer

Use `docker-compose.yml` from this repository (image `ghcr.io/voicub/doshy`; see the file for the stack variables). Set `HA_URL` (your Home Assistant address) and `HA_TOKEN` (a long-lived access token: your Home Assistant profile page, **Security** tab, bottom). Data is in the `housey-data` volume at `/data`.

The image is the same one the add-on uses. Its entrypoint starts as root only to fix the `/data` volume's ownership, then runs the server as the `node` user. When started by the Supervisor (add-on) it reads `/data/options.json` and defaults to the Supervisor's Home Assistant proxy.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Doshy opens but shows no live data ("HA_URL / HA_TOKEN not set") | Docker/Portainer: set both variables. Add-on: leave `ha_url` and `ha_token` empty, or fill in both. |
| Sidebar panel: "Unable to load iframes that load websites over http://..." | Mixed content, see above. With the add-on: update the add-on (0.4.1 or newer, the version that tells the integration its ingress path) and the integration, restart Home Assistant, check that **Configure > The main Doshy entry > Open Doshy through Home Assistant when it runs as an add-on** is on, and run **Developer tools > Actions > Doshy: Refresh dashboards** (the entry switches to ingress by itself once Doshy has answered; the panel then opens `/doshy-card/open.html?to=/api/hassio_ingress/...`). Without the add-on there is no ingress: use an https address. |
| Panel: "Home Assistant would not give this browser access to Doshy"; card: "Home Assistant did not accept this browser's session for Doshy" | The browser could not get an ingress session (see "The ingress session"). Reload the page; open the Doshy add-on from the sidebar once; check that the add-on is running and that its panel is not set to administrators only if you are not one. The card falls back to the address you entered, the panel offers a link to try anyway. |
| Card: "Doshy is not running" | Home Assistant answered 502 or 503 for the add-on: start the Doshy add-on (Settings > Add-ons). |
| Two Doshy entries in the sidebar (add-on and integration) | Switch **Show in the sidebar** off under **Configure > The main Doshy entry**, or hide the add-on's entry. |
| The add-on's sidebar entry is missing | Update the add-on to a version with ingress and restart it; on the add-on page switch **Show in sidebar** on. |
| The sidebar entry opens a blank page or "502" | The add-on is still starting (Doshy needs a few seconds), or it is not running. Reload after the add-on log says `ingress: listening on port 8099` and the Next.js line `Ready`. |
| Sidebar entry: saving fails with "This request did not come from the dashboard" | A proxy in front of Home Assistant changes the page's address in a way Doshy cannot tell is the same site, and the browser is too old to say (no `Sec-Fetch-Site`). Update the browser, or open Doshy on port 3000. |
| "Choose which dashboards..." says Doshy did not answer, is too old, or is not Doshy | Home Assistant asks `/api/index` of the address you entered. Not reachable: check the address with **Reconfigure** (from Home Assistant's side, not your browser's). Too old: update Doshy to a version with mobile dashboards. Not Doshy: the address points at something else. |
| A dashboard's sidebar entry shows the old name | Run **Developer tools > Actions > Doshy: Refresh dashboards** or wait 10 minutes; reload the browser page. A name you typed in the form wins over Doshy's. |
| Sidebar panel is blank or refused | The address is not reachable from your browser (try the IP address), or a proxy in front of Doshy sends `X-Frame-Options: DENY` / a `frame-ancestors` policy: allow your Home Assistant origin. |
| The direct address `http://<host>:3000` does not answer (the sidebar entry still works) | Port 3000 is taken by another add-on or service; change the host port under **Configuration > Network**. |
| "Doshy did not answer at this address" when adding the integration | Doshy is not running, the port is wrong, or Home Assistant cannot reach that host name (use the IP address). |
| Add-on update offered but cannot be downloaded | The version bump was published before its image finished building; wait for the **Build image** workflow. |

## What is verified

**The integration through ingress** (`scripts/ingress-simulator.mjs --sessions`, a real production build of Doshy with a fake Supervisor, the real `doshy-card.js`, `open.html` and session keeper, in headless Chrome over https with a self-signed certificate, so the cookie is really `Secure` and `SameSite=Strict`): the card showed the 3D home, a room view and a mobile dashboard (`dashboard: mobile:<id>`) through the ingress path, with one session created first for all three cards; with the cookie removed a plain frame at the ingress path got `401: Unauthorized`, and the bridge page made the session and then opened the app (the main entry, a fake iframe panel with Home Assistant's sandbox); a session that expired was replaced and one still valid was extended; both the dedicated websocket commands and the older `supervisor/api` route worked, for an administrator and for a user who is not; a Home Assistant that refuses sessions made the card fall back to the address you entered (the mixed content message over https) and the bridge page offer a link; an add-on that is down gave the card "Doshy is not running"; without an ingress answer (not an add-on) the card used the direct address as before; a `to` that was not an ingress path was refused. The simulator logged no request outside the prefix. The Supervisor client, the `/api/index` fields, the card's address rules, the session keeper and the Python helpers (parsing with and without the fields, URL building, panel diffs, the kept address) have unit tests. **Not verified: a real Home Assistant, Supervisor, Nabu Casa or companion app, a phone, an https reverse proxy, and the real frontend's iframe panel (read from `ha-panel-iframe.ts`, which accepts a relative address and sandboxes with `allow-same-origin`).** The websocket commands and the cookie were copied from the sources named above; a Home Assistant that changes them breaks the card's session step, which then falls back as described.

**Ingress** was run for real in a production build behind `scripts/ingress-simulator.mjs` (see above) in headless Chrome: the main page with the 3D scene, the mobile viewer (`/m/<id>`, `?embed=1`, reload on a deep link, switching dashboard), the in-place editor (a chunk that loads later), the Data panel, a 20 MB upload and download with the same checksum, a backup export and import (21 MB, same bytes as through port 3000), the guest page, and a PIN cookie moved under the prefix; the simulator logged no request outside the prefix. The front server, the page rewriting and the in-page script have unit tests (`scripts/ingress-*.test.mjs`, `test/core/utils/base-path.utils.test.ts`). **Not verified: a real Supervisor, https or Nabu Casa, a phone or the companion app.** The Supervisor's and Home Assistant's proxy code (`supervisor/api/ingress.py`, `homeassistant/components/hassio/ingress.py`) was read to build the simulator, which is why `Host`, `X-Forwarded-*` and `Accept-Encoding` behave like theirs in it.

Checked on a development machine: the add-on and integration files parse (YAML, JSON, Python compile), the option-to-environment mapping and version sync have unit tests (`npm test`), the integration's address helper has a test (`python3 -m unittest discover -s tests`), the Docker image builds and starts with the entrypoint, in plain Docker mode and in simulated add-on mode (a mounted `options.json` and a dummy `SUPERVISOR_TOKEN`), and the page answers.

The dashboard parsing, icon mapping, panel specs, panel diffing, option clean-up and the rules hassfest enforces on the texts have unit tests (`tests/test_dashboards.py`, `tests/test_strings.py`). The panel sync, the options flow and `async_setup_entry` were also run against hand-written stand-ins for the Home Assistant modules and a local fake of `/api/index` (not a real Home Assistant, so they prove the integration's own logic and not Home Assistant's behaviour).

Read from the official documentation and source, but **not tested here**: registering the extra panels, the options-flow menu and multi-select, the service and the sidebar entries in a running Home Assistant, installing from the add-on store with a real Supervisor (the proxy URLs `http://supervisor/core/api` and `ws://supervisor/core/api/websocket` were checked against the Supervisor's route table, not against a running one), installing and updating through HACS, the config flow and the panel in a running Home Assistant, and the GitHub workflows (nothing has run).

## More than one Home Assistant

`HA_URL` / `HA_TOKEN` (or the add-on's Supervisor proxy) stay the built-in Main home. Further homes are added in the app (Plans > Homes) and linked per plan: see [multi-home.md](multi-home.md). `DOSHY_ALLOW_CUSTOM_HA=0` switches adding them off.
