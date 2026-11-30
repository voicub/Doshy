"""Hand-written STAND-INS for the Home Assistant, aiohttp and voluptuous modules the integration imports, so its own logic (panels, the answer of ``doshy/config``, retries, the
diagnostics, the file view, the options flow step) runs without Home Assistant. They prove the integration's logic, not Home Assistant's behaviour: nothing here is a real Home Assistant.

``install()`` puts the stand-ins into ``sys.modules`` (once) and returns the imported package ``custom_components.doshy``. ``FakeHass`` is the object the code under test is given.
"""

from __future__ import annotations

import asyncio
import enum
import importlib
import pathlib
import sys
import types
from dataclasses import dataclass
from typing import Any

ROOT = pathlib.Path(__file__).parents[1]


class _AnyAttribute(type):
    def __getattr__(cls, name: str) -> Any:  # TextSelectorType.URL, SelectSelectorMode.LIST, ...
        if name.startswith("__"):
            raise AttributeError(name)
        return _Anything


class _Anything(metaclass=_AnyAttribute):
    """A class that takes any arguments: the selectors and other names the code imports but the tests never use."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        self.args, self.kwargs = args, kwargs

    def __call__(self, *args: Any, **kwargs: Any) -> Any:
        return args[0] if args and callable(args[0]) else _Anything()


class _Module(types.ModuleType):
    def __getattr__(self, name: str) -> Any:
        if name.startswith("__"):
            raise AttributeError(name)
        return _Anything


def _module(name: str, **attrs: Any) -> _Module:
    module = _Module(name)
    module.__dict__.update(attrs)
    sys.modules[name] = module
    parent, _, child = name.rpartition(".")
    if parent in sys.modules:
        setattr(sys.modules[parent], child, module)  # `from homeassistant.helpers import event` finds the stand-in, not a made-up class
    return module


class ClientError(Exception):
    """aiohttp.ClientError"""


@dataclass
class ClientTimeout:
    total: float | None = None


class HTTPNotFound(Exception):
    """aiohttp.web.HTTPNotFound"""


class FileResponse:
    def __init__(self, path: Any, headers: dict[str, str] | None = None) -> None:
        self.path, self.headers = path, headers or {}


class ConfigEntryState(enum.Enum):
    NOT_LOADED = "not_loaded"
    SETUP_IN_PROGRESS = "setup_in_progress"
    LOADED = "loaded"


class _Flow:
    """The few methods of a flow the options step uses; each returns what it was asked to show."""

    config_entry: Any = None

    def __init_subclass__(cls, **kwargs: Any) -> None:  # class DoshyConfigFlow(ConfigFlow, domain=DOMAIN)
        super().__init_subclass__()

    def async_show_menu(self, **kwargs: Any) -> dict[str, Any]:
        return {"type": "menu", **kwargs}

    def async_show_form(self, **kwargs: Any) -> dict[str, Any]:
        return {"type": "form", **kwargs}

    def async_abort(self, **kwargs: Any) -> dict[str, Any]:
        return {"type": "abort", **kwargs}

    def async_create_entry(self, **kwargs: Any) -> dict[str, Any]:
        return {"type": "create_entry", **kwargs}


def _decorator(**marks: Any):
    def wrap(func: Any) -> Any:
        for key, value in marks.items():
            setattr(func, key, value)
        return func

    return wrap


class FakeConnection:
    def __init__(self) -> None:
        self.results: list[Any] = []
        self.errors: list[tuple[str, str]] = []

    def send_result(self, _id: int, result: Any = None) -> None:
        self.results.append(result)

    def send_error(self, _id: int, code: str, message: str) -> None:
        self.errors.append((code, message))


class FakeResponse:
    def __init__(self, status: int, body: bytes) -> None:
        self.status = status
        self._body = body
        self.content = self

    def raise_for_status(self) -> None:
        if self.status >= 400:
            raise ClientError(self.status)

    async def read(self, n: int) -> bytes:
        return self._body[:n]


class FakeSession:
    """``session.get(url, timeout=...)`` answered by ``hass.doshy(url)``: bytes (a 200 answer), an int (that status), or an Exception to raise."""

    def __init__(self, hass: FakeHass) -> None:
        self._hass = hass

    def get(self, url: str, timeout: ClientTimeout | None = None) -> Any:
        hass = self._hass
        hass.fetches.append((url, timeout.total if timeout else None))
        outcome = hass.doshy(url)

        class _Context:
            async def __aenter__(self_inner) -> FakeResponse:
                if isinstance(outcome, Exception):
                    raise outcome
                return FakeResponse(outcome, b"") if isinstance(outcome, int) else FakeResponse(200, outcome)

            async def __aexit__(self_inner, *exc: Any) -> None:
                return None

        return _Context()


class FakeEntry:
    def __init__(self, url: str = "http://homeassistant.local:3000", options: dict[str, Any] | None = None) -> None:
        self.data = {"url": url}
        self.options = options or {}
        self.state = ConfigEntryState.LOADED
        self.unloaders: list[Any] = []
        self.background: list[Any] = []

    def async_create_background_task(self, hass: Any, coro: Any, name: str) -> Any:
        task = asyncio.ensure_future(coro)
        self.background.append(task)
        return task

    def async_on_unload(self, func: Any) -> None:
        self.unloaders.append(func)


class FakeHass:
    """What the code under test is given: entries, a store, panels, timers, one Doshy at ``self.doshy`` (a function url -> outcome), and a record of what was done."""

    def __init__(self) -> None:
        self.entries: list[FakeEntry] = []
        self.stored: dict[str, Any] = {}
        self.panels: dict[str, dict[str, Any]] = {}
        self.later: list[dict[str, Any]] = []
        self.intervals: list[Any] = []
        self.views: list[Any] = []
        self.commands: list[Any] = []
        self.fetches: list[tuple[str, float | None]] = []
        self.extra_js: set[str] = set()
        self.doshy: Any = lambda url: ClientError("not set")
        self.config_entries = types.SimpleNamespace(async_entries=lambda domain: list(self.entries))
        self.http = types.SimpleNamespace(register_view=self.views.append)
        self.services = types.SimpleNamespace(async_register=lambda *args, **kwargs: None)
        self.session = FakeSession(self)

    async def async_add_executor_job(self, func: Any, *args: Any) -> Any:
        return func(*args)


class FakeStore:
    def __init__(self, hass: FakeHass, version: int, key: str) -> None:
        self._hass, self._key = hass, key

    async def async_load(self) -> Any:
        return self._hass.stored.get(self._key)

    async def async_save(self, data: Any) -> None:
        self._hass.stored[self._key] = data


# the keyword arguments of homeassistant.components.frontend.async_register_built_in_panel (checked against Home Assistant 2026.2): an unknown one raises like the real one
_PANEL_ARGS = {"sidebar_title", "sidebar_icon", "sidebar_default_visible", "frontend_url_path", "config", "require_admin", "update", "config_panel_domain"}


def _register_panel(hass: FakeHass, component: str, **kwargs: Any) -> None:
    unknown = set(kwargs) - _PANEL_ARGS
    if unknown:
        raise TypeError(f"async_register_built_in_panel() got an unexpected keyword argument {sorted(unknown)[0]!r}")
    hass.panels[kwargs["frontend_url_path"]] = {"component": component, **kwargs}


def _remove_panel(hass: FakeHass, path: str, warn_if_unknown: bool = True) -> None:
    hass.panels.pop(path, None)


def _call_later(hass: FakeHass, delay: float, action: Any) -> Any:
    item = {"delay": delay, "action": action, "cancelled": False}
    hass.later.append(item)

    def cancel() -> None:
        item["cancelled"] = True

    return cancel


def _track_interval(hass: FakeHass, action: Any, interval: Any, name: str | None = None) -> Any:
    hass.intervals.append((action, interval))
    return lambda: None


def install() -> types.ModuleType:
    """The package under test, imported on top of the stand-ins."""
    if "homeassistant" not in sys.modules:
        _module("aiohttp", ClientError=ClientError, ClientTimeout=ClientTimeout)
        _module("aiohttp.web", HTTPNotFound=HTTPNotFound, FileResponse=FileResponse, Request=object, StreamResponse=object)
        _module("voluptuous", Required=lambda key, **kw: key, Optional=lambda key, **kw: key, Schema=lambda schema, **kw: schema, All=lambda *a, **kw: None, Length=_Anything)
        _module("homeassistant")
        _module("homeassistant.components")
        _module(
            "homeassistant.components.websocket_api",
            ERR_NOT_FOUND="not_found",
            ActiveConnection=FakeConnection,
            websocket_command=lambda schema: _decorator(ws_schema=schema),
            async_response=lambda func: func,
            require_admin=_decorator(ws_admin=True),
            async_register_command=lambda hass, handler: hass.commands.append(handler),
        )
        _module(
            "homeassistant.components.frontend",
            add_extra_js_url=lambda hass, url: hass.extra_js.add(url),
            remove_extra_js_url=lambda hass, url: hass.extra_js.discard(url),
            async_register_built_in_panel=_register_panel,
            async_remove_panel=_remove_panel,
        )
        _module("homeassistant.components.http", HomeAssistantView=type("HomeAssistantView", (), {}))
        _module(
            "homeassistant.config_entries",
            ConfigEntry=_Anything,
            ConfigEntryState=ConfigEntryState,
            ConfigFlow=_Flow,
            ConfigFlowResult=dict,
            OptionsFlowWithReload=_Flow,
            SOURCE_RECONFIGURE="reconfigure",
        )
        _module("homeassistant.const", CONF_URL="url")
        _module("homeassistant.core", HomeAssistant=object, ServiceCall=object, callback=lambda func: func)
        _module("homeassistant.helpers")
        _module("homeassistant.helpers.config_validation", config_entry_only_config_schema=lambda domain: {})
        _module("homeassistant.helpers.event", async_track_time_interval=_track_interval, async_call_later=_call_later)
        _module("homeassistant.helpers.typing", ConfigType=dict)
        _module("homeassistant.helpers.aiohttp_client", async_get_clientsession=lambda hass: hass.session)
        _module("homeassistant.helpers.storage", Store=FakeStore)
        _module("homeassistant.helpers.selector")

        async def async_get_integration(hass: Any, domain: str) -> Any:
            return types.SimpleNamespace(version="0.4.2")

        _module("homeassistant.loader", async_get_integration=async_get_integration)
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    return importlib.import_module("custom_components.doshy")
