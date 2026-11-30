"""Doshy: sidebar panels that show Doshy inside Home Assistant (the main entry, plus one per Doshy dashboard the owner chose), and a Lovelace card (doshy-card).

When Doshy runs as a Home Assistant add-on the browser reaches it through Home Assistant (ingress), so https works; the integration itself always calls Doshy at the configured address."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import CONF_URL
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import (
    CARD_MODULE,
    CARD_URL_BASE,
    DOMAIN,
    REFRESH_MINUTES,
    SERVICE_REFRESH,
    WS_CONFIG,
    WS_INDEX,
)
from .dashboards import DoshyIndexError, card_choices, config_answer
from .panels import PanelSync, async_fetch_index

type DoshyConfigEntry = ConfigEntry[PanelSync]


# Doshy is set up from the UI only (a config entry), never from configuration.yaml
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Once per Home Assistant run: serve the card's files and answer the card's question for the Doshy address.

    This is not done per config entry: a static path can be registered once only (and never removed), and the
    options flow reloads the entry, which would register it again.
    """
    await hass.http.async_register_static_paths(
        # No long cache: the browser asks again and gets the new card after an update (the module's own address carries the version as well)
        [StaticPathConfig(CARD_URL_BASE, str(Path(__file__).parent / "www"), cache_headers=False)]
    )
    websocket_api.async_register_command(hass, _ws_config)
    websocket_api.async_register_command(hass, _ws_index)
    hass.services.async_register(DOMAIN, SERVICE_REFRESH, _refresh_dashboards)
    return True


async def _refresh_dashboards(call: ServiceCall) -> None:
    """The service doshy.refresh_dashboards: compare the sidebar entries with what Doshy has now, without waiting for the ten-minute check."""
    for entry in call.hass.config_entries.async_entries(DOMAIN):
        if entry.state is ConfigEntryState.LOADED:
            await entry.runtime_data.async_refresh()


@callback
@websocket_api.websocket_command({vol.Required("type"): WS_CONFIG})
def _ws_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """What the card shows when it has no url of its own: the Doshy address (with the ingress path in its place when Doshy is an add-on, see ``config_answer``). It holds nothing secret."""
    entries = hass.config_entries.async_entries(DOMAIN)
    if not entries:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, "Doshy is not set up")
        return
    entry = entries[0]
    ingress = entry.runtime_data.ingress if entry.state is ConfigEntryState.LOADED else None
    connection.send_result(msg["id"], config_answer(entry.data[CONF_URL], ingress))


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): WS_INDEX})
@websocket_api.async_response
async def _ws_index(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The mobile dashboards Doshy has, for the card editor's picker. Home Assistant asks Doshy (the browser might not be allowed to), and only names go back."""
    entries = hass.config_entries.async_entries(DOMAIN)
    if not entries:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, "Doshy is not set up")
        return
    try:
        index = await async_fetch_index(hass, entries[0].data[CONF_URL])
    except DoshyIndexError as err:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, f"Doshy could not be asked for its dashboards ({err.code})")
        return
    connection.send_result(msg["id"], {"mobile": card_choices(index)})


def _card_module_url(version: object) -> str:
    """The card's address with the integration version on it, so a new version is fetched at once."""
    return f"{CARD_URL_BASE}/{CARD_MODULE}?v={version or 0}"


async def async_setup_entry(hass: HomeAssistant, entry: DoshyConfigEntry) -> bool:
    """Register the sidebar panels and the card. Changing the options reloads the entry (OptionsFlowWithReload), which registers them again."""
    # The main panel and one per chosen dashboard. Registered at once from what was saved last time (the names, and the ingress address when Doshy is an add-on);
    # the live answer comes from Doshy right after start-up and every REFRESH_MINUTES.
    sync = PanelSync(hass, entry)
    entry.runtime_data = sync
    await sync.async_load()
    sync.apply_saved()
    entry.async_create_background_task(hass, sync.async_refresh(), f"{DOMAIN} dashboards refresh")
    entry.async_on_unload(async_track_time_interval(hass, sync.async_refresh, timedelta(minutes=REFRESH_MINUTES), name=f"{DOMAIN} dashboards refresh"))
    integration = await async_get_integration(hass, DOMAIN)
    add_extra_js_url(hass, _card_module_url(integration.version))  # a set: adding the same address again changes nothing
    return True


async def async_unload_entry(hass: HomeAssistant, entry: DoshyConfigEntry) -> bool:
    """Remove the sidebar panels and the card module (the served files stay until Home Assistant restarts)."""
    entry.runtime_data.remove_all()
    integration = await async_get_integration(hass, DOMAIN)
    remove_extra_js_url(hass, _card_module_url(integration.version))
    return True
