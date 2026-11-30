# Changelog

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
