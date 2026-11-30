"""Config flow and options flow for Doshy."""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any

import aiohttp
import voluptuous as vol

from homeassistant.config_entries import (
    SOURCE_RECONFIGURE,
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.const import CONF_URL
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.selector import (
    IconSelector,
    SelectOptionDict,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)

from .cards import CARD_LOOK_SCHEMA
from .const import (
    CONF_CARD_LOOK,
    CONF_DASHBOARDS,
    CONF_ICON,
    CONF_REQUIRE_ADMIN,
    CONF_SHOW_IN_SIDEBAR,
    CONF_TITLE,
    CONF_USE_INGRESS,
    DEFAULT_ICON,
    DEFAULT_TITLE,
    DEFAULT_URL,
    DIAGNOSE_URL_PATH,
    DOMAIN,
)
from .dashboards import (
    KEY_DOSHY_ICON,
    KEY_NAME,
    DoshyIndexError,
    apply_settings,
    clean_saved,
    kind_label,
    mdi_icon,
    select_dashboards,
    select_options,
    split_key,
)
from .panels import async_fetch_index
from .urls import normalize_url

_LOGGER = logging.getLogger(__name__)

CHECK_TIMEOUT = aiohttp.ClientTimeout(total=10)

ADDRESS_SCHEMA = vol.Schema(
    {vol.Required(CONF_URL): TextSelector(TextSelectorConfig(type=TextSelectorType.URL))}
)

OPTIONS_SCHEMA = vol.Schema(
    {
        vol.Required(CONF_TITLE, default=DEFAULT_TITLE): vol.All(str, vol.Length(min=1)),
        vol.Required(CONF_ICON, default=DEFAULT_ICON): IconSelector(),
        vol.Required(CONF_SHOW_IN_SIDEBAR, default=True): bool,
        vol.Required(CONF_REQUIRE_ADMIN, default=False): bool,
        vol.Required(CONF_USE_INGRESS, default=True): bool,
    }
)


# What to change on one dashboard's sidebar entry. Title and icon are optional: left empty they follow the name and icon in Doshy.
DASHBOARD_SCHEMA = vol.Schema(
    {
        vol.Optional(CONF_TITLE): TextSelector(),
        vol.Optional(CONF_ICON): IconSelector(),
        vol.Required(CONF_SHOW_IN_SIDEBAR, default=True): bool,
        vol.Required(CONF_REQUIRE_ADMIN, default=False): bool,
    }
)


async def _async_is_reachable(hass: HomeAssistant, url: str) -> bool:
    """Whether Doshy answers at this address (from Home Assistant's side; the browser has to reach it too)."""
    session = async_get_clientsession(hass)
    try:
        async with session.get(url, timeout=CHECK_TIMEOUT) as response:
            response.raise_for_status()
    except (aiohttp.ClientError, TimeoutError) as err:
        _LOGGER.debug("Doshy is not reachable at %s: %r", url, err)
        return False
    return True


class DoshyConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ask for the Doshy address, check it answers, and create the entry."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """First setup."""
        return await self._async_address_step("user", user_input, {CONF_URL: DEFAULT_URL})

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Change the Doshy address of the existing entry."""
        return await self._async_address_step(
            "reconfigure", user_input, self._get_reconfigure_entry().data
        )

    async def _async_address_step(
        self,
        step_id: str,
        user_input: dict[str, Any] | None,
        suggested: Mapping[str, Any],
    ) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            suggested = user_input
            try:
                url = normalize_url(user_input[CONF_URL])
            except ValueError:
                errors[CONF_URL] = "invalid_url"
            else:
                if not await _async_is_reachable(self.hass, url):
                    errors[CONF_URL] = "cannot_connect"
                elif self.source == SOURCE_RECONFIGURE:
                    return self.async_update_reload_and_abort(
                        self._get_reconfigure_entry(), data_updates={CONF_URL: url}
                    )
                else:
                    return self.async_create_entry(
                        title=DEFAULT_TITLE, data={CONF_URL: url}
                    )
        return self.async_show_form(
            step_id=step_id,
            data_schema=self.add_suggested_values_to_schema(ADDRESS_SCHEMA, suggested),
            errors=errors,
            description_placeholders={"example": "http://homeassistant.local:3000"},
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> DoshyOptionsFlow:
        """Create the options flow."""
        return DoshyOptionsFlow()


class DoshyOptionsFlow(OptionsFlowWithReload):
    """The configurator: the main sidebar entry, and which Doshy dashboards (mobile dashboards, 3D homes) get a sidebar entry of their own.

    Menu -> "main" (the existing entry's title, icon, visibility), "dashboards" (pick which, then the settings of each new pick) or
    "edit" (change one picked dashboard). Every path ends by saving all options; the entry reloads and the panels are registered again.
    """

    def __init__(self) -> None:
        self._saved: dict[str, dict[str, Any]] | None = None  # the picked dashboards and their settings, as edited in this flow
        self._queue: list[str] = []  # picked dashboards whose settings are still to be asked

    @property
    def saved(self) -> dict[str, dict[str, Any]]:
        if self._saved is None:
            self._saved = clean_saved(self.config_entry.options.get(CONF_DASHBOARDS))
        return self._saved

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """What to configure."""
        menu = ["main", "dashboards"] + (["edit"] if self.saved else []) + ["cards", "diagnostics"]
        return self.async_show_menu(step_id="init", menu_options=menu)

    async def async_step_cards(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """The global default Look of the native Lovelace cards (a card's own ``look:`` is laid over it)."""
        if user_input is not None:
            return self.async_create_entry(data={**self.config_entry.options, CONF_CARD_LOOK: user_input})
        return self.async_show_form(
            step_id="cards",
            data_schema=self.add_suggested_values_to_schema(CARD_LOOK_SCHEMA, self.config_entry.options.get(CONF_CARD_LOOK) or {}),
        )

    async def async_step_diagnostics(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """The state of the link to Doshy, asked of Doshy now, as one block to paste when asking for help (nothing is saved)."""
        sync = getattr(self.config_entry, "runtime_data", None)
        if sync is None:
            return self.async_abort(reason="not_loaded")
        if user_input is not None:
            return self.async_create_entry(data=dict(self.config_entry.options))
        report = await sync.async_diagnose()
        return self.async_show_form(
            step_id="diagnostics",
            data_schema=vol.Schema({}),
            description_placeholders={"report": "\n".join(report["lines"]), "page": f"/{DIAGNOSE_URL_PATH}"},
        )

    async def async_step_main(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Sidebar title, icon, visibility, admin-only and ingress use of the main Doshy entry."""
        if user_input is not None:
            return self.async_create_entry(data={**self.config_entry.options, **user_input})
        return self.async_show_form(
            step_id="main",
            data_schema=self.add_suggested_values_to_schema(
                OPTIONS_SCHEMA, self.config_entry.options
            ),
        )

    async def async_step_dashboards(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Ask Doshy what it has and let the owner tick the ones that get a sidebar entry."""
        url = self.config_entry.data[CONF_URL]
        try:
            index = await async_fetch_index(self.hass, url)
        except DoshyIndexError as err:
            return self.async_abort(reason=err.code, description_placeholders={"url": url})
        if user_input is not None:
            self._saved, self._queue = select_dashboards(self.saved, user_input[CONF_DASHBOARDS], index)
            return await self._async_next_settings()
        available = {key for key, _ in select_options(index)}
        schema = vol.Schema(
            {
                vol.Optional(CONF_DASHBOARDS, default=[k for k in self.saved if k in available]): SelectSelector(
                    SelectSelectorConfig(
                        options=[SelectOptionDict(value=key, label=label) for key, label in select_options(index)],
                        multiple=True,
                        mode=SelectSelectorMode.LIST,
                    )
                )
            }
        )
        return self.async_show_form(step_id="dashboards", data_schema=schema)

    async def async_step_edit(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Choose one picked dashboard to change."""
        if user_input is not None:
            self._queue = [user_input["dashboard"]]
            return await self.async_step_settings()
        schema = vol.Schema(
            {
                vol.Required("dashboard"): SelectSelector(
                    SelectSelectorConfig(
                        options=[
                            SelectOptionDict(value=key, label=f"{kind_label(split_key(key)[0])}: {entry[KEY_NAME]}")  # type: ignore[index]  # clean_saved kept valid keys only
                            for key, entry in self.saved.items()
                        ],
                        mode=SelectSelectorMode.LIST,
                    )
                )
            }
        )
        return self.async_show_form(step_id="edit", data_schema=schema)

    async def async_step_settings(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Title, icon, visibility and admin-only of the dashboard at the front of the queue."""
        key = self._queue[0]
        entry = self.saved[key]
        kind = split_key(key)[0]  # type: ignore[index]  # clean_saved kept valid keys only
        if user_input is not None:
            self.saved[key] = apply_settings(entry, user_input)
            self._queue.pop(0)
            return await self._async_next_settings()
        return self.async_show_form(
            step_id="settings",
            data_schema=self.add_suggested_values_to_schema(DASHBOARD_SCHEMA, entry),
            description_placeholders={
                "kind": kind_label(kind),
                "name": entry[KEY_NAME],
                "default_icon": mdi_icon(entry[KEY_DOSHY_ICON], kind),
            },
        )

    async def _async_next_settings(self) -> ConfigFlowResult:
        """The next dashboard's settings, or save everything when none is left."""
        if self._queue:
            return await self.async_step_settings()
        return self.async_create_entry(data={**self.config_entry.options, CONF_DASHBOARDS: self.saved})
