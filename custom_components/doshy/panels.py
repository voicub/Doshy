"""The sidebar panels (the main Doshy entry and one per chosen Doshy dashboard) and the question to Doshy that keeps them in step."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Callable
from typing import Any

import aiohttp

from homeassistant.components.frontend import async_register_built_in_panel, async_remove_panel
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_URL
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_call_later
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
    DIAGNOSE_URL_PATH,
    DOMAIN,
    PANEL_URL_PATH,
)
from .dashboards import (
    BRIDGE_PATH,
    DIAGNOSE_QUERY,
    DoshyIndex,
    DoshyIndexError,
    IngressInfo,
    PanelSpec,
    build_panel_specs,
    config_answer,
    diff_panels,
    frame_url,
    ingress_from_record,
    ingress_record,
    next_ingress,
    parse_index_text,
)
from .diagnostics import Probe, answer_fields, ingress_reason, is_transient, probe_answered, probe_failed, report_lines

_LOGGER = logging.getLogger(__name__)

INDEX_TIMEOUT = 5  # seconds, a short wait: this runs while Home Assistant starts and while someone has a form open
ASK_TIMEOUT = 6  # a card or the bridge page is waiting: a little more than the Supervisor's own 3 seconds inside Doshy
INDEX_MAX_BYTES = 256 * 1024  # a list of names and icons; more than this is not Doshy's answer
STORE_VERSION = 1
# Doshy is asked again soon after an answer that may get better by itself (Home Assistant started before the add-on, the Supervisor was slow), after these pauses in seconds;
# then it is the ten-minute check alone again.
RETRY_SECONDS = (5, 15, 45, 120, 300)
ASK_MIN_AGE = 10  # a card asks for the address on every page load: Doshy is not asked again within this many seconds ...
FORCE_MIN_AGE = 2  # ... or, when the card says "try again" (a reload, a reconnect, the button), within this many


async def async_fetch_index(hass: HomeAssistant, base_url: str, timeout: float = INDEX_TIMEOUT) -> DoshyIndex:
    """Ask Doshy what dashboards it has (``GET <base>/api/index``). Raises DoshyIndexError whose code names the sentence to show:
    cannot_connect (no answer), no_index (an older Doshy without the list) or invalid_index (the answer is not Doshy's list)."""
    session = async_get_clientsession(hass)
    try:
        async with session.get(f"{base_url}/api/index", timeout=aiohttp.ClientTimeout(total=timeout)) as response:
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
    """Keeps the sidebar panels in step: the main Doshy entry and one per chosen dashboard, which open the bridge page (it finds Doshy when the panel opens: through Home Assistant's
    ingress when Doshy is the add-on, else at the address Doshy was set up with). It also answers the question "where is Doshy for this browser" (``answer``): from what it
    learned of Doshy's index, asking Doshy now when it knows nothing yet. The server side calls always use the address Doshy was set up with."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, version: str | None = None, clock: Callable[[], float] = time.monotonic) -> None:
        self._hass = hass
        self._entry = entry
        self._version = version  # of the integration, told to the card so it can notice a stale file in the browser
        self._clock = clock
        self._store: Store[dict[str, object]] = Store(hass, STORE_VERSION, f"{DOMAIN}.ingress")
        self._registered: dict[str, PanelSpec] = {}
        self._seen: IngressInfo | None = None  # the ingress address of the last answers (kept in the store, so a restart knows it at once)
        self._misses = 0
        self._probe = Probe()  # what the last question to Doshy came back with
        self._asked_at: float | None = None  # clock() when the last question ended
        self._lock = asyncio.Lock()  # one question at a time: callers that wait for it share its answer
        self._retry_step = 0
        self._cancel_retry: Callable[[], None] | None = None
        self._closed = False  # unloaded: an answer that arrives late must not bring panels back
        self._warned = False

    @property
    def use_ingress(self) -> bool:
        return bool(self._entry.options.get(CONF_USE_INGRESS, True))

    @property
    def ingress(self) -> IngressInfo | None:
        """The ingress address the browser should use, or None for Doshy's own address (not an add-on, not known yet, or the owner switched it off)."""
        return self._seen if self.use_ingress else None

    @property
    def probe(self) -> Probe:
        return self._probe

    def answer(self) -> dict[str, Any]:
        """The ``doshy/config`` answer from what is known now (no network)."""
        base_url, ingress = self._entry.data[CONF_URL], self.ingress
        return config_answer(base_url, ingress, answer_fields(base_url, self.use_ingress, ingress, self._probe, self._version))

    async def async_answer(self, force: bool = False) -> dict[str, Any]:
        """The ``doshy/config`` answer, asking Doshy first (a short wait) when no ingress address is known and the reason may be a passing one. ``force`` (the card's "try again": a reload,
        a reconnect, a button) asks even when the reason is a settled one, but never more often than every ``FORCE_MIN_AGE`` seconds."""
        if self.use_ingress and self._seen is None:
            reason = ingress_reason(True, False, self._probe)
            if force or is_transient(reason) or reason == "no_ingress_info":
                await self._ask(FORCE_MIN_AGE if force else ASK_MIN_AGE, ASK_TIMEOUT)
        return self.answer()

    async def async_diagnose(self) -> dict[str, Any]:
        """Ask Doshy now and return the answer plus the lines of the diagnostics block (``doshy/diagnostics``, the options flow)."""
        await self._ask(0, ASK_TIMEOUT)
        panels = [{"path": f"/{path}", "bridge": spec.url.startswith(BRIDGE_PATH)} for path, spec in self._registered.items()]
        lines = report_lines(self._entry.data[CONF_URL], self.use_ingress, self.ingress, self._probe, self._version, panels)
        return {**self.answer(), "panels": panels, "lines": lines}

    async def async_load(self) -> None:
        """Read the ingress address kept from the last run (``answer`` has it before Doshy has been asked)."""
        self._seen = ingress_from_record(await self._store.async_load(), self._entry.data[CONF_URL])

    @callback
    def apply_saved(self) -> None:
        """Register the panels from the saved choice and the names seen last. No network: Home Assistant starts at once even when Doshy is down."""
        self._apply(self._wanted(None))

    async def async_refresh(self, _now: object = None) -> None:
        """Compare with what Doshy has now: renamed or re-iconed dashboards follow, deleted ones lose their panel, the ingress address is noted. When Doshy does not answer, the panels stay as they are."""
        await self._ask(0, INDEX_TIMEOUT)

    def _fresh(self, max_age: float) -> bool:
        return max_age > 0 and self._asked_at is not None and self._clock() - self._asked_at < max_age

    async def _ask(self, max_age: float, timeout: float) -> None:
        """One question to Doshy at a time; skipped when the last one ended less than ``max_age`` seconds ago (a caller that waited on the lock finds it fresh and shares it)."""
        if self._fresh(max_age):
            return
        async with self._lock:
            if self._fresh(max_age):
                return
            await self._async_refresh(timeout)

    async def _async_refresh(self, timeout: float) -> None:
        try:
            index = await async_fetch_index(self._hass, self._entry.data[CONF_URL], timeout)
        except DoshyIndexError as err:
            # said once per outage, not every ten minutes; without chosen dashboards it matters less (the main entry and the card do not depend on the answer)
            level = logging.DEBUG if self._warned or not self._entry.options.get(CONF_DASHBOARDS) else logging.WARNING
            _LOGGER.log(level, "Doshy not refreshed (%s); the sidebar entries stay as they are", err.code)
            self._warned = True
            self._probe = probe_failed(err.code, self._probe)
        else:
            self._warned = False
            if self._closed:
                return
            self._probe = probe_answered(index)
            await self._async_note_ingress(index.ingress)
            self._apply(self._wanted(index))
        self._asked_at = self._clock()
        self._plan_retry()

    def _plan_retry(self) -> None:
        """Ask again soon when the answer may get better by itself (Doshy not up yet, the Supervisor slow); else leave it to the ten-minute check."""
        reason = ingress_reason(self.use_ingress, self._seen is not None, self._probe)
        wanted = self._probe.index == "cannot_connect" or (self.use_ingress and self._seen is None and is_transient(reason))
        if self._cancel_retry:
            self._cancel_retry()
            self._cancel_retry = None
        if not wanted or self._closed:
            self._retry_step = 0
            return
        if self._retry_step >= len(RETRY_SECONDS):
            return
        delay = RETRY_SECONDS[self._retry_step]
        self._retry_step += 1
        self._cancel_retry = async_call_later(self._hass, delay, self.async_refresh)

    async def _async_note_ingress(self, seen: IngressInfo | None) -> None:
        """Keep what the index said about ingress (see ``next_ingress``); a change is written to the store."""
        transient = (self._probe.ingress_error or "").startswith("supervisor_")  # the Supervisor was not answering: that says nothing about the kept address
        kept, self._misses = next_ingress(self._seen, seen, self._misses, transient)
        if kept != self._seen:
            self._seen = kept
            await self._store.async_save(ingress_record(self._entry.data[CONF_URL], kept))

    def _wanted(self, index: DoshyIndex | None) -> list[PanelSpec]:
        base_url, options, bridge = self._entry.data[CONF_URL], self._entry.options, self.use_ingress
        main = PanelSpec(
            url_path=PANEL_URL_PATH,
            title=options.get(CONF_TITLE, DEFAULT_TITLE),
            icon=options.get(CONF_ICON, DEFAULT_ICON),
            url=frame_url(base_url, bridge),
            show_in_sidebar=options.get(CONF_SHOW_IN_SIDEBAR, True),
            require_admin=options.get(CONF_REQUIRE_ADMIN, False),
        )
        # The diagnostics page: always reachable at /doshy-diagnostics, never in the sidebar, administrators only (it lists the panels and the state of the link to Doshy)
        diagnostics = PanelSpec(
            url_path=DIAGNOSE_URL_PATH,
            title="Doshy diagnostics",
            icon="mdi:stethoscope",
            url=f"{BRIDGE_PATH}?{DIAGNOSE_QUERY}",
            show_in_sidebar=False,
            require_admin=True,
        )
        return [main, diagnostics, *build_panel_specs(base_url, options.get(CONF_DASHBOARDS), index, bridge)]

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
                # a panel with no title and no icon is not listed in the sidebar (Home Assistant has no show_in_sidebar argument); its page still opens at its address
                sidebar_title=spec.title if spec.show_in_sidebar else None,
                sidebar_icon=spec.icon if spec.show_in_sidebar else None,
                frontend_url_path=spec.url_path,
                config={"url": spec.url},
                require_admin=spec.require_admin,
                update=True,  # a changed name, icon or address replaces the panel
            )
            self._registered[spec.url_path] = spec

    @callback
    def remove_all(self) -> None:
        for path in self._registered:
            async_remove_panel(self._hass, path, warn_if_unknown=False)
        self._registered.clear()
        self._closed = True
        if self._cancel_retry:
            self._cancel_retry()
            self._cancel_retry = None
