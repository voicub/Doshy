"""The rules hassfest and HACS enforce on the integration's texts, checked without Home Assistant."""

import json
import pathlib
import re
import unittest

HERE = pathlib.Path(__file__).parents[1] / "custom_components" / "doshy"
strings = json.loads((HERE / "strings.json").read_text())


class Strings(unittest.TestCase):
    def test_english_translation_mirrors_strings(self):
        self.assertEqual(strings, json.loads((HERE / "translations" / "en.json").read_text()))

    def test_no_literal_urls(self):  # hassfest: addresses go in through description_placeholders
        self.assertIsNone(re.search(r"https?://", json.dumps(strings)))

    def test_every_flow_step_has_a_title_and_options_steps_match_the_code(self):
        flow = (HERE / "config_flow.py").read_text()
        for step in strings["options"]["step"]:
            with self.subTest(step=step):
                self.assertIn("title", strings["options"]["step"][step])
                self.assertTrue(f"async_step_{step}" in flow or step in ("init",), step)
        for step in re.findall(r'step_id="(\w+)"', flow):
            self.assertTrue(step in strings["options"]["step"] or step in strings["config"]["step"], step)

    def test_menu_entries_have_steps(self):
        for option in strings["options"]["step"]["init"]["menu_options"]:
            self.assertIn(f"async_step_{option}", (HERE / "config_flow.py").read_text())

    def test_abort_reasons_in_the_code_have_texts(self):
        codes = {"cannot_connect", "no_index", "invalid_index"}  # DoshyIndexError codes (dashboards.py)
        self.assertLessEqual(codes, set(strings["options"]["abort"]))
        for code in re.findall(r'DoshyIndexError\("(\w+)"\)', (HERE / "dashboards.py").read_text() + (HERE / "panels.py").read_text()):
            self.assertIn(code, codes)

    def test_service_is_described_and_listed(self):
        self.assertIn("refresh_dashboards", strings["services"])
        self.assertIn("refresh_dashboards:", (HERE / "services.yaml").read_text())

    def test_settings_placeholders_are_all_given(self):
        text = json.dumps(strings["options"]["step"]["settings"])
        given = {"kind", "name", "default_icon"}  # description_placeholders of async_step_settings
        self.assertLessEqual(set(re.findall(r"\{(\w+)\}", text)), given)


if __name__ == "__main__":
    unittest.main()
