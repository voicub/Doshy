"""The native Lovelace cards on the integration side: the module's address, the global default Look and its websocket answer. The Look lists must equal the TypeScript ones.
Run: python3 -m unittest discover -s tests (Home Assistant stand-ins from ha_stubs.py)."""

import pathlib
import re
import unittest

from ha_stubs import FakeConnection, FakeEntry, FakeHass, install

pkg = install()
from custom_components.doshy import _ws_card_defaults, cards, const  # noqa: E402

ROOT = pathlib.Path(__file__).parents[1]


def ts_list(name: str) -> list[str]:
    """The string items of `export const NAME = [...] as const;` in the Look model."""
    text = (ROOT / "src/features/mobile/domain/mobile-look.model.ts").read_text()
    body = re.search(rf"export const {name} = \[(.*?)\] as const", text, re.S).group(1)
    return re.findall(r"'([^']+)'", body)


class CardsModule(unittest.TestCase):
    def test_the_bundle_is_shipped_where_the_module_address_points(self):
        self.assertTrue((ROOT / "custom_components/doshy/www" / const.CARDS_MODULE).is_file())

    def test_address_carries_the_version(self):
        self.assertEqual(cards.cards_module_url("0.4.2"), "/doshy-card/cards/doshy-cards.js?v=0.4.2")
        self.assertEqual(cards.cards_module_url(None), "/doshy-card/cards/doshy-cards.js?v=0")


class LookLists(unittest.TestCase):
    def test_presets_equal_the_typescript_ones(self):
        self.assertEqual(cards.LOOK_PRESETS, ["ha"] + ts_list("LOOK_PRESET_IDS"))

    def test_card_styles_equal_the_typescript_ones(self):
        self.assertEqual(cards.CARD_STYLES, ts_list("CARD_STYLES"))


class CardLook(unittest.TestCase):
    def test_nothing_saved_is_the_default_preset(self):
        for saved in (None, {}, "x", [], {"preset": "nope"}):
            with self.subTest(saved=saved):
                self.assertEqual(cards.card_look(saved), {"preset": "ha"})

    def test_atelier_stays_selectable(self):
        self.assertEqual(cards.card_look({"preset": "atelier"}), {"preset": "atelier"})
        self.assertEqual(cards.card_look({"preset": "ha", "accent": "#f80"}), {"preset": "ha", "palette": {"accent": "#ff8800"}})

    def test_only_valid_values_survive(self):
        look = cards.card_look({"preset": "cyber-neon", "card_style": "neon", "accent": "#F80", "glow": 150, "radius": 12.4})
        self.assertEqual(look, {"preset": "cyber-neon", "card": {"style": "neon"}, "palette": {"accent": "#ff8800"}, "fx": {"glow": 100}, "shape": {"radius": 12}})

    def test_bad_values_are_dropped(self):
        look = cards.card_look({"preset": "classic", "card_style": "wooden", "accent": "red", "glow": True, "radius": "x"})
        self.assertEqual(look, {"preset": "classic"})

    def test_accent_forms(self):
        self.assertEqual(cards.card_look({"accent": "#ABCDEF"})["palette"], {"accent": "#abcdef"})
        self.assertEqual(cards.card_look({"accent": "abc"})["palette"], {"accent": "#aabbcc"})
        self.assertNotIn("palette", cards.card_look({"accent": "#12345"}))
        self.assertNotIn("palette", cards.card_look({"accent": 5}))


class CardDefaultsCommand(unittest.TestCase):
    def test_answers_the_saved_look(self):
        hass = FakeHass()
        hass.entries.append(FakeEntry(options={const.CONF_CARD_LOOK: {"preset": "synthwave"}}))
        connection = FakeConnection()
        _ws_card_defaults(hass, connection, {"id": 1, "type": "doshy/card_defaults"})
        self.assertEqual(connection.results, [{"look": {"preset": "synthwave"}}])

    def test_no_entry_answers_nothing(self):
        connection = FakeConnection()
        _ws_card_defaults(FakeHass(), connection, {"id": 1, "type": "doshy/card_defaults"})
        self.assertEqual(connection.results, [{"look": None}])


if __name__ == "__main__":
    unittest.main()
