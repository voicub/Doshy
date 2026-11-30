"""The sidebar panels (the main Doshy entry and one per chosen Doshy dashboard) and the question to Doshy that keeps them in step."""

from __future__ import annotations

import logging

import aiohttp

from homeassistant.components.frontend import async_register_built_in_panel, async_remove_panel
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_URL
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store

from .const import (
    CONF_DASHBOARDS,
    CONF_ICON,
    CONF_REQUIRE_ADMIN,
    CONF_SHOW_IN_SIDEBAR,
    CONF_TITLE,
    CONF_USE_INGRESS,
    DEFAULT_ICON,
    DEFAULT_TITLE,
    DOMAIN,
    PANEL_URL_PATH,
)
from .dashboards import (
    DoshyIndex,
    DoshyIndexError,
    IngressInfo,
    PanelSpec,
    build_panel_specs,
    diff_panels,
    frame_url,
    ingress_from_record,
    ingress_record,
    next_ingress,
    parse_index_text,
)

_LOGGER = logging.getLogger(__name__)

INDEX_TIMEOUT = aiohttp.ClientTimeout(total=5)  # a short wait: this runs while Home Assistant starts and while someone has a form open
INDEX_MAX_BYTES = 256 * 1024  # a list of names and icons; more than this is not Doshy's answer
STORE_VERSION = 1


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
    """Keeps the sidebar panels in step: the main Doshy entry and one per chosen dashboard. They open Doshy through Home Assistant (ingress) when Doshy
    runs as an add-on and says so in its index, else at the address Doshy was set up with. The server side calls always use that address."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self._hass = hass
        self._entry = entry
        self._store: Store[dict[str, object]] = Store(hass, STORE_VERSION, f"{DOMAIN}.ingress")
        self._registered: dict[str, PanelSpec] = {}
        self._seen: IngressInfo | None = None  # the ingress address of the last answers (kept in the store, so a restart registers the right panels at once)
        self._misses = 0
        self._closed = False  # unloaded: an answer that arrives late must not bring panels back
        self._warned = False

    @property
    def ingress(self) -> IngressInfo | None:
        """The ingress address the browser should use, or None for Doshy's own address (not an add-on, not known yet, or the owner switched it off)."""
        return self._seen if self._entry.options.get(CONF_USE_INGRESS, True) else None

    async def async_load(self) -> None:
        """Read the ingress address kept from the last run (the panels are registered from it before Doshy has been asked)."""
        self._seen = ingress_from_record(await self._store.async_load(), self._entry.data[CONF_URL])

    @callback
    def apply_saved(self) -> None:
        """Register the panels from the saved choice and the names seen last. No network: Home Assistant starts at once even when Doshy is down."""
        self._apply(self._wanted(None))

    async def async_refresh(self, _now: object = None) -> None:
        """Compare with what Doshy has now: renamed or re-iconed dashboards follow, deleted ones lose their panel, the ingress address is noted. When Doshy does not answer, the panels stay as they are."""
        try:
            index = await async_fetch_index(self._hass, self._entry.data[CONF_URL])
        except DoshyIndexError as err:
            # said once per outage, not every ten minutes; without chosen dashboards it matters less (the main entry and the card do not depend on the answer)
            level = logging.DEBUG if self._warned or not self._entry.options.get(CONF_DASHBOARDS) else logging.WARNING
            _LOGGER.log(level, "Doshy not refreshed (%s); the sidebar entries stay as they are", err.code)
            self._warned = True
            return
        self._warned = False
        if self._closed:
            return
        await self._async_note_ingress(index.ingress)
        self._apply(self._wanted(index))

    async def _async_note_ingress(self, seen: IngressInfo | None) -> None:
        """Keep what the index said about ingress (see ``next_ingress``); a change is written to the store."""
        kept, self._misses = next_ingress(self._seen, seen, self._misses)
        if kept != self._seen:
            self._seen = kept
            await self._store.async_save(ingress_record(self._entry.data[CONF_URL], kept))

    def _wanted(self, index: DoshyIndex | None) -> list[PanelSpec]:
        base_url, options, ingress = self._entry.data[CONF_URL], self._entry.options, self.ingress
        main = PanelSpec(
            url_path=PANEL_URL_PATH,
            title=options.get(CONF_TITLE, DEFAULT_TITLE),
            icon=options.get(CONF_ICON, DEFAULT_ICON),
            url=frame_url(base_url, ingress),
            show_in_sidebar=options.get(CONF_SHOW_IN_SIDEBAR, True),
            require_admin=options.get(CONF_REQUIRE_ADMIN, False),
        )
        return [main, *build_panel_specs(base_url, options.get(CONF_DASHBOARDS), index, ingress)]

    @callback
    def _apply(self, wanted: list[PanelSpec]) -> None:
        diff = diff_panels(self._registered, wanted)
        for path in diff.remove:
            async_remove_panel(self._hass, path, warn_if_unknown=False)
            del self._registered[path]
        for spec in diff.upsert:
            async_register_built_in_panel(
                self._hass,
                "iframe",  # the frontend's built-in page-in-a-frame panel (what panel_iframe used)
                sidebar_title=spec.title,
                sidebar_icon=spec.icon,
                frontend_url_path=spec.url_path,
                config={"url": spec.url},
                require_admin=spec.require_admin,
                show_in_sidebar=spec.show_in_sidebar,
                update=True,  # a changed name, icon or address replaces the panel
            )
            self._registered[spec.url_path] = spec

    @callback
    def remove_all(self) -> None:
        for path in self._registered:
            async_remove_panel(self._hass, path, warn_if_unknown=False)
        self._registered.clear()
        self._closed = True
