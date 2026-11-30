"""Doshy: sidebar panels that show Doshy inside Home Assistant (the main entry, plus one per Doshy dashboard the owner chose), and a Lovelace card (doshy-card).

When Doshy runs as a Home Assistant add-on the browser reaches it through Home Assistant (ingress), so https works; the integration itself always calls Doshy at the configured address."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.config_entries import ConfigEntry, ConfigEntryState
from homeassistant.const import CONF_URL
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .assets import CardFilesView
from .cards import card_look, cards_module_url
from .const import (
    CARD_MODULE,
    CARD_URL_BASE,
    CONF_CARD_LOOK,
    DOMAIN,
    REFRESH_MINUTES,
    SERVICE_REFRESH,
    WS_CARD_DEFAULTS,
    WS_CONFIG,
    WS_DIAGNOSTICS,
    WS_INDEX,
)
from .dashboards import DoshyIndexError, card_choices
from .panels import PanelSync, async_fetch_index

type DoshyConfigEntry = ConfigEntry[PanelSync]


# Doshy is set up from the UI only (a config entry), never from configuration.yaml
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Once per Home Assistant run: serve the card's files and answer the card's question for the Doshy address.

    This is not done per config entry: a route can be registered once only (and never removed), and the
    options flow reloads the entry, which would register it again.
    """
    # A view, not a static path: it answers ``Cache-Control: no-cache`` (a static path either sends no cache header, which lets a browser reuse an old copy of a helper
    # module for days, or caches for a month), so a file changed by a HACS update is read again at once. The card module's own address carries the version as well.
    hass.http.register_view(CardFilesView(hass, Path(__file__).parent / "www"))
    websocket_api.async_register_command(hass, _ws_config)
    websocket_api.async_register_command(hass, _ws_diagnostics)
    websocket_api.async_register_command(hass, _ws_index)
    websocket_api.async_register_command(hass, _ws_card_defaults)
    hass.services.async_register(DOMAIN, SERVICE_REFRESH, _refresh_dashboards)
    return True


async def _refresh_dashboards(call: ServiceCall) -> None:
    """The service doshy.refresh_dashboards: compare the sidebar entries with what Doshy has now, without waiting for the ten-minute check."""
    for entry in call.hass.config_entries.async_entries(DOMAIN):
        if entry.state is ConfigEntryState.LOADED:
            await entry.runtime_data.async_refresh()


def _sync_of(hass: HomeAssistant) -> PanelSync | None:
    """The running panel sync, or None when Doshy is not set up or its entry has not got that far."""
    entries = hass.config_entries.async_entries(DOMAIN)
    return getattr(entries[0], "runtime_data", None) if entries else None


@websocket_api.websocket_command({vol.Required("type"): WS_CONFIG, vol.Optional("refresh", default=False): bool})
@websocket_api.async_response
async def _ws_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Where Doshy is for this browser (what the card and the bridge page ask): the Doshy address, with the ingress path in its place when Doshy is an add-on, and why there is no ingress path when it is not
    (see ``PanelSync.answer``). When no ingress path is known the integration asks Doshy now (a short wait) instead of answering from what it learned earlier; ``refresh`` asks even when the reason is a settled one
    (the card's "try again"). It holds nothing secret."""
    sync = _sync_of(hass)
    if sync is None:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, "Doshy is not set up")
        return
    connection.send_result(msg["id"], await sync.async_answer(msg["refresh"]))


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): WS_DIAGNOSTICS})
@websocket_api.async_response
async def _ws_diagnostics(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The state of the link to Doshy, asked of Doshy now: the answer of ``doshy/config`` plus ``lines``, the block to paste when asking for help (the ingress path itself is not in it)."""
    sync = _sync_of(hass)
    if sync is None:
        connection.send_error(msg["id"], websocket_api.ERR_NOT_FOUND, "Doshy is not set up")
        return
    connection.send_result(msg["id"], await sync.async_diagnose())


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


@callback
@websocket_api.websocket_command({vol.Required("type"): WS_CARD_DEFAULTS})
def _ws_card_defaults(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """The global default Look of the native cards (chosen in the options, Card look); a card's own ``look:`` is laid over it. Nothing secret, any signed in user may read it."""
    entries = hass.config_entries.async_entries(DOMAIN)
    connection.send_result(msg["id"], {"look": card_look(entries[0].options.get(CONF_CARD_LOOK)) if entries else None})


def _card_module_url(version: object) -> str:
    """The card's address with the integration version on it, so a new version is fetched at once."""
    return f"{CARD_URL_BASE}/{CARD_MODULE}?v={version or 0}"


async def async_setup_entry(hass: HomeAssistant, entry: DoshyConfigEntry) -> bool:
    """Register the sidebar panels and the card. Changing the options reloads the entry (OptionsFlowWithReload), which registers them again."""
    # The main panel and one per chosen dashboard. Registered at once from what was saved last time (the names, and the ingress address when Doshy is an add-on);
    # the live answer comes from Doshy right after start-up and every REFRESH_MINUTES.
    integration = await async_get_integration(hass, DOMAIN)
    sync = PanelSync(hass, entry, str(integration.version) if integration.version else None)
    entry.runtime_data = sync
    await sync.async_load()
    sync.apply_saved()
    entry.async_create_background_task(hass, sync.async_refresh(), f"{DOMAIN} dashboards refresh")
    entry.async_on_unload(async_track_time_interval(hass, sync.async_refresh, timedelta(minutes=REFRESH_MINUTES), name=f"{DOMAIN} dashboards refresh"))
    add_extra_js_url(hass, _card_module_url(integration.version))  # a set: adding the same address again changes nothing
    add_extra_js_url(hass, cards_module_url(integration.version))  # the native cards: they need neither Doshy nor ingress
    return True


async def async_unload_entry(hass: HomeAssistant, entry: DoshyConfigEntry) -> bool:
    """Remove the sidebar panels and the card module (the served files stay until Home Assistant restarts)."""
    entry.runtime_data.remove_all()
    integration = await async_get_integration(hass, DOMAIN)
    remove_extra_js_url(hass, _card_module_url(integration.version))
    remove_extra_js_url(hass, cards_module_url(integration.version))
    return True
