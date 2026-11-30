"""Which Doshy dashboards get a sidebar entry in Home Assistant. No Home Assistant imports, so tests can load it on its own.

Doshy lists what it has at ``GET <doshy>/api/index`` (mobile dashboards and 3D plans). The options flow lets the owner pick some of them;
this module turns the pick plus that list into sidebar panel specs, and compares them with what is registered.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any
from urllib.parse import quote, urlencode

KIND_MOBILE = "mobile"
KIND_PLAN = "plan"

MAX_LISTED = 200  # per kind: a fuller list than a household has is a broken answer, not a dashboard collection
MAX_NAME = 60  # the sidebar clips long names anyway
MAX_SAVED_NAME = 120

# What an entry of the saved choice holds. Names equal the options keys of the main panel (const.py; a test keeps them together).
KEY_TITLE = "title"
KEY_ICON = "icon"
KEY_SHOW = "show_in_sidebar"
KEY_ADMIN = "require_admin"
# Last Doshy name and icon seen: what the panel is called while Doshy cannot be asked (at start-up, or when it is down).
KEY_NAME = "name"
KEY_DOSHY_ICON = "doshy_icon"

# Doshy as a Home Assistant add-on is served by Home Assistant itself at /api/hassio_ingress/<token> (same origin as the browser: no mixed content, no open port).
# Doshy tells that path in /api/index ("ingress", with the add-on's "addonSlug"), or why it has none ("ingressError", a short code). Shapes are checked again here: the answer is untrusted text.
INGRESS_PATH = re.compile(r"^/api/hassio_ingress/[A-Za-z0-9_-]{1,128}$")
ADDON_SLUG = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")  # the Supervisor's own slug rule allows a dot
INGRESS_ERROR = re.compile(r"^[a-z0-9_]{1,40}$")
# The page the sidebar panels open: it asks the integration (doshy/config) where Doshy is at that moment, makes sure the browser holds an ingress session cookie when it is
# the add-on, then goes there (www/open.html). Equals CARD_URL_BASE + "/open.html" (const.py; a test keeps them together). ``?diagnose=1`` shows the diagnostics instead.
BRIDGE_PATH = "/doshy-card/open.html"
DIAGNOSE_QUERY = "diagnose=1"
MISSES_TO_CLEAR = 2  # answers without an ingress address, one after the other, before the kept one is dropped

ICON_FALLBACK = {KIND_MOBILE: "mdi:view-dashboard", KIND_PLAN: "mdi:floor-plan"}
DEFAULT_TITLE = "Doshy"

# Doshy's icon ids are Phosphor names (a plan has house, building, garden, office, cabin, garage, studio, shop; a mobile dashboard may use any
# of the app's icons). Left side: Doshy. Right side: the closest Material Design icon Home Assistant knows. An id not listed gets the fallback.
MDI_BY_DOSHY_ICON = {
    "house": "mdi:home",
    "house-line": "mdi:home",
    "house-simple": "mdi:home",
    "home": "mdi:home",
    "building": "mdi:office-building",
    "buildings": "mdi:office-building",
    "garden": "mdi:tree",
    "tree": "mdi:tree",
    "plant": "mdi:sprout",
    "flower": "mdi:flower",
    "office": "mdi:briefcase",
    "briefcase": "mdi:briefcase",
    "cabin": "mdi:image-filter-hdr",
    "mountains": "mdi:image-filter-hdr",
    "tent": "mdi:tent",
    "garage": "mdi:car",
    "car": "mdi:car",
    "studio": "mdi:palette",
    "paint-brush": "mdi:palette",
    "shop": "mdi:storefront",
    "storefront": "mdi:storefront",
    "lightbulb": "mdi:lightbulb",
    "lamp": "mdi:lamp",
    "light": "mdi:lightbulb",
    "thermometer": "mdi:thermometer",
    "fire": "mdi:fire",
    "snowflake": "mdi:snowflake",
    "fan": "mdi:fan",
    "drop": "mdi:water",
    "lightning": "mdi:flash",
    "plug": "mdi:power-plug",
    "battery": "mdi:battery",
    "sun": "mdi:white-balance-sunny",
    "moon": "mdi:weather-night",
    "cloud": "mdi:weather-cloudy",
    "wind": "mdi:weather-windy",
    "camera": "mdi:cctv",
    "video-camera": "mdi:video",
    "shield": "mdi:shield-home",
    "shield-check": "mdi:shield-check",
    "lock": "mdi:lock",
    "lock-key": "mdi:lock",
    "key": "mdi:key",
    "bell": "mdi:bell",
    "door": "mdi:door",
    "door-open": "mdi:door-open",
    "bed": "mdi:bed",
    "couch": "mdi:sofa",
    "bathtub": "mdi:bathtub",
    "toilet": "mdi:toilet",
    "shower": "mdi:shower",
    "cooking-pot": "mdi:pot-steam",
    "fork-knife": "mdi:silverware-fork-knife",
    "washing-machine": "mdi:washing-machine",
    "television": "mdi:television",
    "tv": "mdi:television",
    "speaker-high": "mdi:speaker",
    "music-notes": "mdi:music",
    "play": "mdi:play",
    "users": "mdi:account-group",
    "user": "mdi:account",
    "baby": "mdi:baby-face",
    "dog": "mdi:dog",
    "cat": "mdi:cat",
    "paw-print": "mdi:paw",
    "map-pin": "mdi:map-marker",
    "map-trifold": "mdi:map",
    "squares-four": "mdi:view-dashboard",
    "layout": "mdi:view-dashboard",
    "grid-four": "mdi:view-grid",
    "list": "mdi:format-list-bulleted",
    "star": "mdi:star",
    "heart": "mdi:heart",
    "device-mobile": "mdi:cellphone",
    "chart-line": "mdi:chart-line",
    "gauge": "mdi:gauge",
    "wrench": "mdi:wrench",
    "gear": "mdi:cog",
    "note": "mdi:note-text",
    "sliders": "mdi:tune",
}


class DoshyIndexError(ValueError):
    """Doshy could not be asked, or what it answered is not a Doshy index. ``code`` names the sentence the flow shows (strings.json options.abort)."""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class IngressInfo:
    """Where Home Assistant serves the Doshy add-on: ``path`` is ``/api/hassio_ingress/<token>`` (same origin as the browser), ``slug`` the add-on's id in the Supervisor (None from a Doshy that did not say)."""

    path: str
    slug: str | None = None


@dataclass(frozen=True)
class Listed:
    """One dashboard Doshy has."""

    key: str  # "m3" (mobile dashboard 3) or "p2" (3D plan 2): the same text in the options and in the panel's address
    kind: str
    id: int
    name: str
    icon: str  # Doshy's own icon id
    is_home: bool = False  # the plan Doshy calls the home plan


@dataclass(frozen=True)
class DoshyIndex:
    version: str
    dashboards: tuple[Listed, ...]
    ingress: IngressInfo | None = None  # only an add-on tells it; an older Doshy never does
    ingress_error: str | None = None  # why there is none, when Doshy knows (0.4.2 and newer): see diagnostics.py

    def by_key(self) -> dict[str, Listed]:
        return {d.key: d for d in self.dashboards}

    @property
    def mobile(self) -> tuple[Listed, ...]:
        return tuple(d for d in self.dashboards if d.kind == KIND_MOBILE)


@dataclass(frozen=True)
class PanelSpec:
    """What one sidebar panel looks like. Equal specs mean nothing to change."""

    url_path: str
    title: str
    icon: str
    url: str
    show_in_sidebar: bool
    require_admin: bool


@dataclass(frozen=True)
class PanelDiff:
    upsert: tuple[PanelSpec, ...]  # new or changed: register (replacing the old one)
    remove: tuple[str, ...]  # url paths no longer wanted


def make_key(kind: str, number: int) -> str:
    return f"{'m' if kind == KIND_MOBILE else 'p'}{number}"


def split_key(key: object) -> tuple[str, int] | None:
    """``"m3"`` -> ``("mobile", 3)``; anything else None."""
    if not isinstance(key, str) or len(key) < 2 or not key[1:].isascii() or not key[1:].isdigit():
        return None
    number = int(key[1:])
    if number < 1 or key[0] not in "mp":
        return None
    return (KIND_MOBILE if key[0] == "m" else KIND_PLAN, number)


def panel_path(key: str) -> str:
    """The panel's address inside Home Assistant (``/doshy-m3``). The main panel keeps ``/doshy``."""
    return f"doshy-{key}"


def dashboard_url(base_url: str, kind: str, number: int) -> str:
    """Where the panel's frame points. A mobile dashboard header-less (Home Assistant's sidebar is its switcher); a 3D plan is the whole app pinned to that plan, like the main panel."""
    if kind == KIND_MOBILE:
        return f"{base_url}/m/{number}?embed=1"
    return f"{base_url}/?plan={number}"


def frame_url(base_url: str, bridge: bool, suffix: str = "") -> str:
    """The address a sidebar panel's frame opens. With ``bridge`` (the owner has not switched ingress off): the bridge page, which asks the integration where Doshy is when the panel opens
    (the add-on's ingress path, once known, else Doshy's own address), makes sure the browser has an ingress session cookie (Home Assistant's own add-on panels create one before their
    frame loads; a plain frame would be refused with 401) and goes to ``<that address><suffix>``. It says in plain words when it cannot. Without ``bridge``: Doshy's own address (``base_url`` + ``suffix``)."""
    if not bridge:
        return f"{base_url}{suffix}"
    return f"{BRIDGE_PATH}?{urlencode({'path': suffix or '/'}, quote_via=quote)}"


def config_answer(base_url: str, ingress: IngressInfo | None, extra: Mapping[str, Any] | None = None) -> dict[str, Any]:
    """What the websocket command ``doshy/config`` tells the card and the bridge page. ``url`` is what the card puts in its frame: the ingress path (same origin as Home Assistant) when there is
    one, else Doshy's address; ``direct`` is always Doshy's own address (what the card uses when ingress is off or not wanted). ``extra`` adds the state fields of ``PanelSync.answer``
    (``use_ingress``, ``reason``, ``transient``, ``index``, ``doshy_version``, ``integration``): nothing secret."""
    return {"url": ingress.path if ingress else base_url, "ingress": ingress is not None, "direct": base_url, "slug": ingress.slug if ingress else None, **(extra or {})}


def _positive_int(value: object) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) and value > 0 else None


def _text(value: object, limit: int) -> str:
    return " ".join(value.split())[:limit] if isinstance(value, str) else ""


def parse_index(payload: object) -> DoshyIndex:
    """The parsed answer of ``/api/index``; bad entries are skipped, a wrong shape raises DoshyIndexError("invalid_index")."""
    if not isinstance(payload, Mapping) or payload.get("app") != "doshy":
        raise DoshyIndexError("invalid_index")
    home = _positive_int(payload.get("defaultPlanId"))
    found: dict[str, Listed] = {}
    for field, kind in (("mobile", KIND_MOBILE), ("plans", KIND_PLAN)):
        items = payload.get(field)
        if not isinstance(items, list):
            continue
        for item in items[:MAX_LISTED]:
            number = _positive_int(item.get("id")) if isinstance(item, Mapping) else None
            if number is None:
                continue
            key = make_key(kind, number)
            icon = _text(item.get("icon"), 32)
            found.setdefault(key, Listed(key, kind, number, _text(item.get("name"), MAX_SAVED_NAME) or f"{kind} {number}", icon, kind == KIND_PLAN and number == home))
    version = payload.get("version")
    return DoshyIndex(version if isinstance(version, str) else "", tuple(found.values()), parse_ingress(payload), parse_ingress_error(payload))


def parse_index_text(text: str) -> DoshyIndex:
    """``parse_index`` for the response body as text."""
    try:
        return parse_index(json.loads(text))
    except ValueError as err:  # includes DoshyIndexError (a ValueError) and JSONDecodeError
        raise err if isinstance(err, DoshyIndexError) else DoshyIndexError("invalid_index") from err


def parse_ingress(payload: Mapping[str, Any]) -> IngressInfo | None:
    """The ingress address in an ``/api/index`` answer (``ingress``, ``addonSlug``); None when absent or not shaped like one (an older Doshy, Doshy outside the add-on)."""
    path = payload.get("ingress")
    if not isinstance(path, str) or not INGRESS_PATH.fullmatch(path):
        return None
    slug = payload.get("addonSlug")
    return IngressInfo(path, slug if isinstance(slug, str) and ADDON_SLUG.fullmatch(slug) else None)


def parse_ingress_error(payload: Mapping[str, Any]) -> str | None:
    """The reason Doshy gave for having no ingress address (``ingressError``), when it is a short code; None when absent or not shaped like one."""
    code = payload.get("ingressError")
    return code if isinstance(code, str) and INGRESS_ERROR.fullmatch(code) else None


def next_ingress(kept: IngressInfo | None, seen: IngressInfo | None, misses: int, transient: bool = False) -> tuple[IngressInfo | None, int]:
    """The ingress address to use after one more answer of Doshy, and how many answers in a row lacked it. An address that appears or changes is taken at once;
    a kept one that the answers stop mentioning is dropped only after ``MISSES_TO_CLEAR`` in a row (one blip, like a Supervisor that is not ready yet, must not flip the panels).
    An answer that says the Supervisor is not answering (``transient``) says nothing about the kept address and counts for nothing."""
    if seen is not None:
        return seen, 0
    if transient:
        return kept, misses
    if kept is None or misses + 1 < MISSES_TO_CLEAR:
        return kept, misses + (kept is not None)
    return None, 0


def ingress_record(base_url: str, ingress: IngressInfo | None) -> dict[str, Any]:
    """What is kept between restarts (a ``Store``): the last ingress address seen, with the Doshy address it was seen at."""
    return {"url": base_url, "path": ingress.path if ingress else None, "slug": ingress.slug if ingress else None}


def ingress_from_record(raw: object, base_url: str) -> IngressInfo | None:
    """The kept ingress address, or None when nothing is kept, it is malformed, or it was seen at another Doshy address (after Reconfigure)."""
    if not isinstance(raw, Mapping) or raw.get("url") != base_url:
        return None
    return parse_ingress({"ingress": raw.get("path"), "addonSlug": raw.get("slug")})


def mdi_icon(doshy_icon: str, kind: str) -> str:
    """The Material Design icon for a Doshy icon id (an ``mdi:`` name stays as it is); the kind's fallback when unknown."""
    if is_icon(doshy_icon):
        return doshy_icon
    return MDI_BY_DOSHY_ICON.get(doshy_icon, ICON_FALLBACK[kind])


def is_icon(value: object) -> bool:
    """A Home Assistant icon name such as ``mdi:home``: a prefix, a colon and a name, all lower case."""
    if not isinstance(value, str) or value.count(":") != 1 or len(value) > 64:
        return False
    prefix, name = value.split(":")
    return all(part and part.replace("-", "").replace("_", "").isalnum() and part == part.lower() and part.isascii() for part in (prefix, name))


def kind_label(kind: str) -> str:
    return "Mobile dashboard" if kind == KIND_MOBILE else "3D home"


def select_options(index: DoshyIndex) -> list[tuple[str, str]]:
    """(key, label) for the multi-select: mobile dashboards first, then the 3D homes, the home plan marked."""
    ordered = sorted(index.dashboards, key=lambda d: d.kind != KIND_MOBILE)  # stable: Doshy's own order inside each kind
    return [(d.key, f"{kind_label(d.kind)}: {d.name}" + (" (home plan)" if d.is_home else "")) for d in ordered]


def new_choice(listed: Listed) -> dict[str, Any]:
    """The saved settings of a dashboard picked for the first time: everything follows Doshy."""
    return {KEY_NAME: listed.name, KEY_DOSHY_ICON: listed.icon, KEY_SHOW: True, KEY_ADMIN: False}


def clean_saved(raw: object) -> dict[str, dict[str, Any]]:
    """The ``dashboards`` option cut down to well-formed entries (options are stored data: never trust their shape)."""
    out: dict[str, dict[str, Any]] = {}
    if not isinstance(raw, Mapping):
        return out
    for key, value in raw.items():
        parts = split_key(key)
        if parts is None or not isinstance(value, Mapping):
            continue
        entry: dict[str, Any] = {
            KEY_NAME: _text(value.get(KEY_NAME), MAX_SAVED_NAME) or f"{parts[0]} {parts[1]}",
            KEY_DOSHY_ICON: _text(value.get(KEY_DOSHY_ICON), 32),
            KEY_SHOW: value.get(KEY_SHOW) is not False,
            KEY_ADMIN: value.get(KEY_ADMIN) is True,
        }
        if title := _text(value.get(KEY_TITLE), MAX_NAME):
            entry[KEY_TITLE] = title
        if is_icon(value.get(KEY_ICON)):
            entry[KEY_ICON] = value[KEY_ICON]
        out[key] = entry
    return out


def select_dashboards(saved: Mapping[str, Mapping[str, Any]], chosen: Iterable[str], index: DoshyIndex) -> tuple[dict[str, dict[str, Any]], list[str]]:
    """The saved settings after the owner picked ``chosen``: kept ones keep their settings and get Doshy's current name and icon, new ones get defaults,
    the rest are dropped. Also the keys that are new (the flow asks their settings next)."""
    known = index.by_key()
    out: dict[str, dict[str, Any]] = {}
    added: list[str] = []
    for key in chosen:
        listed = known.get(key)
        if listed is None or key in out:
            continue
        if key in saved:
            out[key] = {**saved[key], KEY_NAME: listed.name, KEY_DOSHY_ICON: listed.icon}
        else:
            out[key] = new_choice(listed)
            added.append(key)
    return out, added


def apply_settings(entry: Mapping[str, Any], user_input: Mapping[str, Any]) -> dict[str, Any]:
    """One dashboard's saved entry with the form's answers in it. An empty title or icon means 'follow Doshy' and is not stored."""
    out = {k: v for k, v in entry.items() if k not in (KEY_TITLE, KEY_ICON)}
    out[KEY_SHOW] = user_input.get(KEY_SHOW) is not False
    out[KEY_ADMIN] = user_input.get(KEY_ADMIN) is True
    if title := _text(user_input.get(KEY_TITLE), MAX_NAME):
        out[KEY_TITLE] = title
    if is_icon(user_input.get(KEY_ICON)):
        out[KEY_ICON] = user_input[KEY_ICON]
    return out


def build_panel_specs(base_url: str, saved: object, index: DoshyIndex | None, bridge: bool = False) -> list[PanelSpec]:
    """The panels the saved choice wants. With the index, a dashboard Doshy no longer has gets none (its stale panel is then removed) and names and
    icons follow Doshy; without it (Doshy not asked or down) the last names and icons seen are used. With ``bridge`` the frames open the bridge page
    (``frame_url``), which finds Doshy when the panel opens; without it they open Doshy's own address."""
    known = index.by_key() if index else None
    specs: list[PanelSpec] = []
    for key, entry in clean_saved(saved).items():
        kind, number = split_key(key)  # type: ignore[misc]  # clean_saved kept valid keys only
        name, doshy_icon = entry[KEY_NAME], entry[KEY_DOSHY_ICON]
        if known is not None:
            listed = known.get(key)
            if listed is None:
                continue
            name, doshy_icon = listed.name, listed.icon
        specs.append(
            PanelSpec(
                url_path=panel_path(key),
                title=(entry.get(KEY_TITLE) or name or DEFAULT_TITLE)[:MAX_NAME],
                icon=entry.get(KEY_ICON) or mdi_icon(doshy_icon, kind),
                url=frame_url(base_url, bridge, dashboard_url("", kind, number)),
                show_in_sidebar=entry[KEY_SHOW],
                require_admin=entry[KEY_ADMIN],
            )
        )
    return specs


def diff_panels(current: Mapping[str, PanelSpec], wanted: Iterable[PanelSpec]) -> PanelDiff:
    """What to register and what to remove to go from ``current`` (url path -> spec) to ``wanted``."""
    wanted_by_path = {spec.url_path: spec for spec in wanted}
    upsert = tuple(spec for path, spec in wanted_by_path.items() if current.get(path) != spec)
    remove = tuple(path for path in current if path not in wanted_by_path)
    return PanelDiff(upsert, remove)


def card_choices(index: DoshyIndex) -> list[dict[str, str]]:
    """What the Lovelace card's editor offers for ``dashboard:``: the mobile dashboards, as ``mobile:<id>`` with their names."""
    return [{"value": f"mobile:{d.id}", "label": d.name} for d in index.mobile]
