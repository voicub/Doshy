# Changelog

## 0.4.1

- The HACS integration now opens Doshy through ingress when it runs as this add-on: the main panel, the per-dashboard sidebar entries and `type: custom:doshy-card` work on https and Nabu Casa dashboards, with no port, proxy or setting. Doshy tells the integration its ingress path in `GET /api/index` (`ingress`, `addonSlug`, read from the Supervisor). Update the integration (HACS, restart Home Assistant) as well. With both installed, switch off "Show in the sidebar" for the integration's main entry to avoid two Doshy entries.

## 0.4.0

- Doshy opens in the Home Assistant sidebar through ingress (like Zigbee2MQTT): works over https and Nabu Casa, behind Home Assistant's login, with no port or reverse proxy. Port 3000 still works. Inside the sidebar there is no offline copy and guest links cannot be made (use the direct address for those).

## 0.1.0

- First release of the add-on.
