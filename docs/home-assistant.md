# Home Assistant

One repository, `https://github.com/voicub/Doshy`, offers Doshy to Home Assistant in two ways. They work together:

| | What it is | Gives you |
|---|---|---|
| **Add-on** (`repository.yaml`, `doshy/`) | The Doshy server in a container that the Supervisor runs | Doshy itself, on port 3000, with no token to create |
| **Integration** (`hacs.json`, `custom_components/doshy/`) | Installed with HACS | A **Doshy entry in the sidebar** that shows Doshy inside Home Assistant, optionally **one more entry per Doshy dashboard** (your mobile dashboards and 3D homes), and a **Doshy card** for dashboards ([lovelace-card.md](lovelace-card.md)) |

HACS cannot install add-ons, so the add-on comes from the add-on store and the sidebar integration from HACS. Without Supervisor (Container or Core installs) run Doshy with Docker (C below) and still use the integration for the sidebar.

## A. Add-on (Home Assistant OS or Supervised)

1. **Settings > Add-ons > Add-on store**, menu **⋮ > Repositories**, paste `https://github.com/voicub/Doshy`, **Add**.
2. Open **Doshy** in the store, **Install**, **Start**, then **Open Web UI** (or `http://<home assistant host>:3000`).
3. Optional: **Configuration** tab (Sketchfab token, dawn curtain automation, your own satellite tiles). Restart the add-on after changing options.

The add-on reaches Home Assistant through the Supervisor (`http://supervisor/core`, with the add-on's own token); `ha_url` and `ha_token` are only for a Home Assistant somewhere else. Data (database, backups, imported models) lives in the add-on's `/data`, which Home Assistant backups include.

**No ingress.** Home Assistant's ingress serves an add-on under a path that is different per installation (`/api/hassio_ingress/<token>/`). Doshy is a Next.js app that uses absolute paths (`/_next/...`, `/api/...`) and fixes its base path when it is built, so it would need every URL rewritten on the way through. There is no cheap correct way, so ingress is off and the add-on uses a port with an **Open Web UI** button. The sidebar entry comes from the integration (B).

## B. Sidebar panel (HACS)

1. In HACS: **⋮ > Custom repositories**, URL `https://github.com/voicub/Doshy`, category **Integration**, **Add**.
2. Download **Doshy** and restart Home Assistant. Needs Home Assistant 2026.4 or newer.
3. **Settings > Devices & services > Add integration > Doshy.** Enter the address of Doshy (default `http://homeassistant.local:3000`). Home Assistant checks that it answers there.
4. **Configure** on the entry is the configurator: **The main Doshy entry** sets the sidebar title, icon, whether it shows in the sidebar, and whether only administrators see it; **Choose which dashboards get a sidebar entry** is described below. **Reconfigure** changes the address.

The integration registers a sidebar panel (Home Assistant's built-in `iframe` panel, at `/doshy`) and removes it on unload. It also serves the `doshy-card` Lovelace card and adds it to every dashboard (see [lovelace-card.md](lovelace-card.md): add a card, choose **Doshy**). It has no entities and no background work.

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

What each entry opens: a mobile dashboard at `<doshy address>/m/<id>?embed=1` (no header: the Home Assistant sidebar is the switcher); a 3D home at `<doshy address>/?plan=<id>` (the whole Doshy app, pinned to that plan, like the main entry). The main entry stays exactly as it was and keeps its address `/doshy`; the extra ones live at `/doshy-m<id>` and `/doshy-p<id>`. Existing installations need no change: with nothing ticked there are no extra entries.

**Staying in step.** The integration asks Doshy (`GET <doshy address>/api/index`: names and icons only, no cards, entities or secrets; five second limit) right after it loads, every 10 minutes, and when the service **`doshy.refresh_dashboards`** runs (Developer tools > Actions). A renamed or re-iconed dashboard follows, and an entry whose dashboard was deleted in Doshy disappears. Home Assistant never waits for Doshy to start: the entries are registered at once from the names it saw last, and corrected when Doshy answers. If Doshy is down, the entries stay as they are (one warning in the log per outage). Ticking a dashboard needs Doshy to answer; if it cannot, the form says so in plain words (not reachable, too old to list its dashboards, or not a Doshy).

Home Assistant keeps the sidebar order and any per-user hiding the user set; these entries are ordinary panels. Entries are not removed from the sidebar of a browser that already has the page open until it reloads.

### Mixed content: https Home Assistant and http Doshy

A browser refuses to show an `http` page inside an `https` page. If you open Home Assistant over `https` (Nabu Casa, a reverse proxy), the panel shows an error instead of Doshy. Either:

- serve Doshy over `https` as well (a reverse proxy in front of port 3000, e.g. Nginx Proxy Manager or Caddy) and enter that `https://` address, or
- skip the sidebar and open Doshy directly (the add-on's **Open Web UI**, or `http://<host>:3000`).

The address you enter must work **in your browser** as well as from Home Assistant; `homeassistant.local` works only where your device resolves it, otherwise use the IP address.

## C. Docker or Portainer

Use `docker-compose.yml` from this repository (image `ghcr.io/voicub/doshy`; see the file for the stack variables). Set `HA_URL` (your Home Assistant address) and `HA_TOKEN` (a long-lived access token: your Home Assistant profile page, **Security** tab, bottom). Data is in the `housey-data` volume at `/data`.

The image is the same one the add-on uses. Its entrypoint starts as root only to fix the `/data` volume's ownership, then runs the server as the `node` user. When started by the Supervisor (add-on) it reads `/data/options.json` and defaults to the Supervisor's Home Assistant proxy.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Doshy opens but shows no live data ("HA_URL / HA_TOKEN not set") | Docker/Portainer: set both variables. Add-on: leave `ha_url` and `ha_token` empty, or fill in both. |
| Sidebar panel: "Unable to load iframes that load websites over http://..." | Mixed content, see above. |
| "Choose which dashboards..." says Doshy did not answer, is too old, or is not Doshy | Home Assistant asks `/api/index` of the address you entered. Not reachable: check the address with **Reconfigure** (from Home Assistant's side, not your browser's). Too old: update Doshy to a version with mobile dashboards. Not Doshy: the address points at something else. |
| A dashboard's sidebar entry shows the old name | Run **Developer tools > Actions > Doshy: Refresh dashboards** or wait 10 minutes; reload the browser page. A name you typed in the form wins over Doshy's. |
| Sidebar panel is blank or refused | The address is not reachable from your browser (try the IP address), or a proxy in front of Doshy sends `X-Frame-Options: DENY` / a `frame-ancestors` policy: allow your Home Assistant origin. |
| Add-on page: Open Web UI does nothing | Port 3000 is taken by another add-on or service; change the host port under **Configuration > Network**. |
| "Doshy did not answer at this address" when adding the integration | Doshy is not running, the port is wrong, or Home Assistant cannot reach that host name (use the IP address). |
| Add-on update offered but cannot be downloaded | The version bump was published before its image finished building; wait for the **Build image** workflow. |

## What is verified

Checked on a development machine: the add-on and integration files parse (YAML, JSON, Python compile), the option-to-environment mapping and version sync have unit tests (`npm test`), the integration's address helper has a test (`python3 -m unittest discover -s tests`), the Docker image builds and starts with the entrypoint, in plain Docker mode and in simulated add-on mode (a mounted `options.json` and a dummy `SUPERVISOR_TOKEN`), and the page answers.

The dashboard parsing, icon mapping, panel specs, panel diffing, option clean-up and the rules hassfest enforces on the texts have unit tests (`tests/test_dashboards.py`, `tests/test_strings.py`). The panel sync, the options flow and `async_setup_entry` were also run against hand-written stand-ins for the Home Assistant modules and a local fake of `/api/index` (not a real Home Assistant, so they prove the integration's own logic and not Home Assistant's behaviour).

Read from the official documentation and source, but **not tested here**: registering the extra panels, the options-flow menu and multi-select, the service and the sidebar entries in a running Home Assistant, installing from the add-on store with a real Supervisor (the proxy URLs `http://supervisor/core/api` and `ws://supervisor/core/api/websocket` were checked against the Supervisor's route table, not against a running one), installing and updating through HACS, the config flow and the panel in a running Home Assistant, and the GitHub workflows (nothing has run).

## More than one Home Assistant

`HA_URL` / `HA_TOKEN` (or the add-on's Supervisor proxy) stay the built-in Main home. Further homes are added in the app (Plans > Homes) and linked per plan: see [multi-home.md](multi-home.md). `DOSHY_ALLOW_CUSTOM_HA=0` switches adding them off.
