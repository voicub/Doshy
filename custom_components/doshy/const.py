"""Constants for the Doshy integration."""

from __future__ import annotations

DOMAIN = "doshy"

# The hidden administrators' page that shows the diagnostics (the same bridge page, ``?diagnose=1``): it is never in the sidebar.
DIAGNOSE_URL_PATH = "doshy-diagnostics"

# The sidebar panel lives at /doshy. One config entry only (manifest: single_config_entry), so the path never collides with itself.
PANEL_URL_PATH = "doshy"

# The Lovelace card (www/doshy-card.js): its files are served under CARD_URL_BASE, and the integration adds the module to every dashboard.
CARD_URL_BASE = "/doshy-card"
CARD_MODULE = "doshy-card.js"
# The native cards (no iframe, no Doshy server needed): one bundle built from src/features/lovelace by scripts/build-cards.mjs, loaded on every dashboard.
CARDS_MODULE = "cards/doshy-cards.js"
WS_CARD_DEFAULTS = "doshy/card_defaults"  # the global default Look of the native cards (options: Card look)
WS_CONFIG = "doshy/config"
WS_DIAGNOSTICS = "doshy/diagnostics"  # the state of the link to Doshy, one block to paste when asking for help (administrators)
WS_INDEX = "doshy/index"  # the Doshy dashboards the card's editor can offer (asked of Doshy by the integration: the browser may not reach it with CORS)
SERVICE_REFRESH = "refresh_dashboards"

# The extra panels are compared with what Doshy has now this often (new names, icons, deleted dashboards)
REFRESH_MINUTES = 10

CONF_TITLE = "title"
CONF_ICON = "icon"
CONF_SHOW_IN_SIDEBAR = "show_in_sidebar"
CONF_REQUIRE_ADMIN = "require_admin"
# Doshy as a Home Assistant add-on is opened through Home Assistant (ingress: same origin, so https works) unless this is switched off. Default on.
CONF_USE_INGRESS = "use_ingress"
# The extra sidebar panels: key ("m3" mobile dashboard 3, "p2" 3D plan 2) -> that panel's settings (dashboards.py)
CONF_DASHBOARDS = "dashboards"
# The global default Look of the native cards: {preset, card_style, accent, glow, radius} (cards.py)
CONF_CARD_LOOK = "card_look"

# Doshy's own default port (docker-compose.yml, the add-on). The Home Assistant host name is the usual place it runs.
DEFAULT_URL = "http://homeassistant.local:3000"
DEFAULT_TITLE = "Doshy"
DEFAULT_ICON = "mdi:floor-plan"
