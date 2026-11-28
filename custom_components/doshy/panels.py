"""The extra sidebar panels (one per chosen Doshy dashboard) and the question to Doshy that keeps them in step."""

from __future__ import annotations

import logging

import aiohttp

from homeassistant.components.frontend import async_register_built_in_panel, async_remove_panel
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_URL
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import CONF_DASHBOARDS
from .dashboards import DoshyIndex, DoshyIndexError, PanelSpec, build_panel_specs, diff_panels, parse_index_text

_LOGGER = logging.getLogger(__name__)

INDEX_TIMEOUT = aiohttp.ClientTimeout(total=5)  # a short wait: this runs while Home Assistant starts and while someone has a form open
INDEX_MAX_BYTES = 256 * 1024  # a list of names and icons; more than this is not Doshy's answer


async def async_fetch_index(hass: HomeAssistant, base_url: str) -> DoshyIndex:
    """Ask Doshy what dashboards it has (``GET <base>/api/index``). Raises DoshyIndexError whose code names the sentence to show:
    cannot_connect (no answer), no_index (an older Doshy without the list) or invalid_index (the answer is not Doshy's list)."""
    session = async_get_clientsession(hass)
    try:
        async with session.get(f"{base_url}/api/index", timeout=INDEX_TIMEOUT) as response:
            if response.status == 404:
                raise DoshyIndexError("no_index")
            response.raise_for_status()
            body = await response.content.read(INDEX_MAX_BYTES + 1)
    except (aiohttp.ClientError, TimeoutError) as err:
        _LOGGER.debug("Doshy did not answer the dashboard list at %s: %r", base_url, err)
        raise DoshyIndexError("cannot_connect") from err
    if len(body) > INDEX_MAX_BYTES:
        raise DoshyIndexError("invalid_index")
    return parse_index_text(body.decode("utf-8", "replace"))


class PanelSync:
    """Keeps one sidebar panel per chosen dashboard, and takes them away when the entry unloads."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self._hass = hass
        self._entry = entry
        self._registered: dict[str, PanelSpec] = {}
        self._closed = False  # unloaded: an answer that arrives late must not bring panels back
        self._warned = False

    @callback
    def apply_saved(self) -> None:
        """Register the panels from the saved choice and the names seen last. No network: Home Assistant starts at once even when Doshy is down."""
        self._apply(build_panel_specs(self._entry.data[CONF_URL], self._entry.options.get(CONF_DASHBOARDS), None))

    async def async_refresh(self, _now: object = None) -> None:
        """Compare with what Doshy has now: renamed or re-iconed dashboards follow, deleted ones lose their panel. When Doshy does not answer, the panels stay as they are."""
        try:
            index = await async_fetch_index(self._hass, self._entry.data[CONF_URL])
        except DoshyIndexError as err:
            level = logging.DEBUG if self._warned else logging.WARNING  # said once per outage, not every ten minutes
            _LOGGER.log(level, "Doshy dashboards not refreshed (%s); the sidebar entries stay as they are", err.code)
            self._warned = True
            return
        self._warned = False
        if not self._closed:
            self._apply(build_panel_specs(self._entry.data[CONF_URL], self._entry.options.get(CONF_DASHBOARDS), index))

    @callback
    def _apply(self, wanted: list[PanelSpec]) -> None:
        diff = diff_panels(self._registered, wanted)
        for path in diff.remove:
            async_remove_panel(self._hass, path, warn_if_unknown=False)
            del self._registered[path]
        for spec in diff.upsert:
            async_register_built_in_panel(
                self._hass,
                "iframe",  # the same built-in page-in-a-frame panel as the main Doshy entry
                sidebar_title=spec.title,
                sidebar_icon=spec.icon,
                frontend_url_path=spec.url_path,
                config={"url": spec.url},
                require_admin=spec.require_admin,
                show_in_sidebar=spec.show_in_sidebar,
                update=True,  # a changed name or icon replaces the panel
            )
            self._registered[spec.url_path] = spec

    @callback
    def remove_all(self) -> None:
        for path in self._registered:
            async_remove_panel(self._hass, path, warn_if_unknown=False)
        self._registered.clear()
        self._closed = True
