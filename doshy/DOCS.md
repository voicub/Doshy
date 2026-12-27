# Doshy add-on

## Install and start

1. Add the repository `https://github.com/voicub/Doshy` in **Settings > Add-ons > Add-on store > ⋮ > Repositories**.
2. Install **Doshy** and start it. **Doshy** appears in the sidebar (or select **Open Web UI**). Direct access stays at `http://<your Home Assistant host>:3000`.

With the default options nothing else is needed: the add-on reaches Home Assistant through the Supervisor with its own token.
Home Assistant's time zone is passed to the add-on by the Supervisor.

## Options

| Option | What it does |
|---|---|
| `ha_url` | Only for a Home Assistant somewhere else (e.g. `https://ha.example.com`). Leave empty on a normal installation. |
| `ha_token` | A long-lived access token (profile page, Security tab). Only together with `ha_url`. |
| `sketchfab_token` | Optional. Lets Doshy download real 3D car models. |
| `poly_pizza_key` | Optional. A free key from poly.pizza/settings/api: turns on the Poly Pizza library in the model finder. The other libraries (Poly Haven, Smithsonian, Khronos, NASA) need no key. |
| `automation` | Dawn curtain automation (default on). Off: the sun-blocking curtains are never closed by themselves. |
| `shared_websocket` | One shared WebSocket to Home Assistant, with the entity list kept up to date by its events (default on, far fewer requests to Home Assistant). Off: one connection per request and a read of every entity once a second while a page is open, as before 0.10.3. Restart the add-on after changing it. |
| `site_tile_url`, `site_tile_max_zoom`, `site_tile_credit` | Optional. Your own satellite tile provider for the Surroundings photo (default: Esri World Imagery). |
| `nextzen_api_key` | Optional. A free key from developers.nextzen.org: lets Surroundings draw buildings and roads from the 3D city model (the Vectiler tool is already in the image). Tile positions around your home, rounded, are sent to Nextzen. |

Options are read when the add-on starts: restart it after changing them.

## Sidebar

Doshy uses Home Assistant's ingress, like Zigbee2MQTT: the **Doshy** entry in the sidebar shows the whole app inside Home Assistant, over https and Nabu Casa too, behind Home Assistant's login, with no port to open and no reverse proxy. If the entry is missing, switch **Show in sidebar** on at the top of this page. You do not need the Doshy HACS integration for it. The integration is for the dashboard card (`type: custom:doshy-card`) and an entry per Doshy dashboard in the sidebar: with this add-on it opens Doshy through ingress on its own (works over https, no setup). If you keep the integration's main panel too you get two **Doshy** entries; switch **Show in the sidebar** off under the integration's **Configure > The main Doshy entry**.

The add-on tells the integration where Home Assistant serves it: `GET /api/index` on port 3000 carries `ingress` (`/api/hassio_ingress/<token>`) and `addonSlug`, or `ingressError` (a short code) when it cannot find its address. That path opens nothing without a Home Assistant login session. If the card or the integration's sidebar entries say they cannot reach Doshy, open `/doshy-diagnostics` in Home Assistant (administrators) or **Settings > Devices & services > Doshy > Configure > Check the connection to Doshy**: it says why and what to do (see docs/home-assistant.md).

Inside the sidebar there is no offline copy (the service worker is off) and guest links cannot be made; do both from the direct address `http://<host>:3000` (kiosk tablets, a reverse proxy for guests).

## Security

- The sidebar entry (ingress) is protected by Home Assistant's login; every Home Assistant user may open it, administrators or not.
- Port 3000 has no login: anyone on your network can open Doshy and, through it, control what the add-on's Home Assistant access allows. Do not forward it to the internet; put it behind a reverse proxy with authentication if you must.
- `homeassistant_api` gives the add-on administrator access to Home Assistant through the Supervisor (needed to read states and call services).

## Backups

The add-on is stopped while Home Assistant backs it up (the database is copied as a whole). The map cache (`site-cache`) is left out and downloaded again when needed.

## Support

Issues: https://github.com/voicub/Doshy/issues
