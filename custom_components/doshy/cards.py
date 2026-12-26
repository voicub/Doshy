"""The native Lovelace cards (www/cards/doshy-cards.js): the module's address and the global default Look every card starts from.

The default Look is chosen once in the integration's options (Settings > Devices & services > Doshy > Configure > Card look); a card's own ``look:`` is laid over it.
The browser reads it through the websocket command ``doshy/card_defaults``; it holds nothing secret."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.helpers.selector import (
    BooleanSelector,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
)

from .const import CARD_URL_BASE, CARDS_MODULE, CONF_CARD_LOOK

# The Look presets and card styles of src/features/mobile/domain/mobile-look.model.ts (the Look engine the cards share) after the cards' own `ha` (Follow Home Assistant, src/features/lovelace/domain/lovelace-ha-look.utils.ts): tests/test_cards.py keeps these lists equal to the TypeScript ones.
LOOK_PRESETS = ["ha", "aurora", "cyber-neon", "synthwave", "holo-glass", "midnight-ink", "paper-light", "brutalist", "terminal-green", "sunset-mesh", "mono-minimal", "candy-pop", "classic", "atelier"]
CARD_STYLES = ["glass", "solid", "outline", "neon", "neumorph", "brutal", "paper", "holo"]

KEY_PRESET = "preset"
KEY_STYLE = "card_style"
KEY_ACCENT = "accent"
KEY_GLOW = "glow"
KEY_RADIUS = "radius"
DEFAULT_PRESET = "ha"


def cards_module_url(version: object) -> str:
    """The cards module's address with the integration version on it, so a new version is fetched at once."""
    return f"{CARD_URL_BASE}/{CARDS_MODULE}?v={version or 0}"


def _select(options: list[str]) -> SelectSelector:
    return SelectSelector(SelectSelectorConfig(options=options, mode=SelectSelectorMode.DROPDOWN))


CARD_LOOK_SCHEMA = vol.Schema(
    {
        vol.Required(KEY_PRESET, default=DEFAULT_PRESET): _select(LOOK_PRESETS),
        vol.Optional(KEY_STYLE): _select(CARD_STYLES),
        vol.Optional(KEY_ACCENT): TextSelector(),
        vol.Optional(KEY_GLOW): NumberSelector(NumberSelectorConfig(min=0, max=100, step=1, mode=NumberSelectorMode.SLIDER)),
        vol.Optional(KEY_RADIUS): NumberSelector(NumberSelectorConfig(min=0, max=40, step=1, mode=NumberSelectorMode.SLIDER)),
    }
)


def _hex(value: Any) -> str | None:
    """``#rgb`` or ``#rrggbb`` (any case) as ``#rrggbb``, or None."""
    if not isinstance(value, str):
        return None
    v = value.strip().lstrip("#")
    if len(v) == 3:
        v = "".join(c * 2 for c in v)
    if len(v) != 6 or any(c not in "0123456789abcdefABCDEF" for c in v):
        return None
    return f"#{v.lower()}"


def card_look(saved: Any) -> dict[str, Any]:
    """What ``doshy/card_defaults`` answers for the saved options: ``{"preset": ..., "card": {...}, "palette": {...}, "fx": {...}, "shape": {...}}``.

    Only valid values survive; an empty or unknown option is simply left out, so the preset decides.
    """
    s = saved if isinstance(saved, dict) else {}
    preset = s.get(KEY_PRESET)
    look: dict[str, Any] = {"preset": preset if preset in LOOK_PRESETS else DEFAULT_PRESET}
    if s.get(KEY_STYLE) in CARD_STYLES:
        look["card"] = {"style": s[KEY_STYLE]}
    accent = _hex(s.get(KEY_ACCENT))
    if accent:
        look["palette"] = {"accent": accent}
    glow = s.get(KEY_GLOW)
    if isinstance(glow, (int, float)) and not isinstance(glow, bool):
        look["fx"] = {"glow": max(0, min(100, round(glow)))}
    radius = s.get(KEY_RADIUS)
    if isinstance(radius, (int, float)) and not isinstance(radius, bool):
        look["shape"] = {"radius": max(0, min(40, round(radius)))}
    return look
