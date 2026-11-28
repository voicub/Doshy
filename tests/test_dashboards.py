"""Run: python3 -m unittest discover -s tests (standard library only; dashboards.py and const.py are loaded by path so Home Assistant is not needed)."""

import importlib.util
import json
import pathlib
import sys
import unittest

HERE = pathlib.Path(__file__).parents[1] / "custom_components" / "doshy"


def load(name):
    spec = importlib.util.spec_from_file_location(f"doshy_{name}", HERE / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # dataclasses look their module up here
    spec.loader.exec_module(module)
    return module


d = load("dashboards")
const = load("const")

BASE = "http://doshy.local:3000"

INDEX = {
    "app": "doshy",
    "version": "0.3.0",
    "mobile": [{"id": 3, "name": "Kids", "icon": "house"}, {"id": 4, "name": "Lights", "icon": "lightbulb"}],
    "plans": [{"id": 1, "name": "Home", "icon": "house"}, {"id": 2, "name": "Cabin", "icon": "cabin"}],
    "defaultPlanId": 1,
}


def index(**changes):
    return d.parse_index({**INDEX, **changes})


class ParseIndex(unittest.TestCase):
    def test_reads_both_kinds_and_marks_the_home_plan(self):
        got = index()
        self.assertEqual([x.key for x in got.dashboards], ["m3", "m4", "p1", "p2"])
        self.assertEqual(got.version, "0.3.0")
        self.assertEqual([x.is_home for x in got.dashboards], [False, False, True, False])
        self.assertEqual([x.id for x in got.mobile], [3, 4])

    def test_skips_bad_entries_and_repeats(self):
        got = index(mobile=[{"id": 0, "name": "x"}, {"id": True}, {"id": "3"}, "x", None, {"id": 5}, {"id": 5, "name": "again"}], plans="no")
        self.assertEqual([(x.key, x.name) for x in got.dashboards], [("m5", "mobile 5")])

    def test_names_are_clipped_and_tidied(self):
        got = index(mobile=[{"id": 1, "name": "  A\n\tB  " + "x" * 500, "icon": 7}])
        self.assertTrue(got.dashboards[0].name.startswith("A B x"))
        self.assertEqual(len(got.dashboards[0].name), d.MAX_SAVED_NAME)
        self.assertEqual(got.dashboards[0].icon, "")

    def test_rejects_what_is_not_a_doshy_index(self):
        for bad in (None, [], "x", {}, {"app": "other"}, {"mobile": []}):
            with self.subTest(bad=bad), self.assertRaises(d.DoshyIndexError) as ctx:
                d.parse_index(bad)
            self.assertEqual(ctx.exception.code, "invalid_index")

    def test_text_form(self):
        self.assertEqual(len(d.parse_index_text(json.dumps(INDEX)).dashboards), 4)
        for bad in ("", "{", "<html>", "[1]"):
            with self.subTest(bad=bad), self.assertRaises(d.DoshyIndexError):
                d.parse_index_text(bad)


class Keys(unittest.TestCase):
    def test_roundtrip_and_refusals(self):
        self.assertEqual(d.make_key("mobile", 3), "m3")
        self.assertEqual(d.split_key("p12"), ("plan", 12))
        for bad in ("", "m", "m0", "x3", "m-1", "m3a", "m٣", None, 3):
            with self.subTest(bad=bad):
                self.assertIsNone(d.split_key(bad))

    def test_panel_paths_and_urls(self):
        self.assertEqual(d.panel_path("m3"), "doshy-m3")
        self.assertEqual(d.dashboard_url(BASE, "mobile", 3), f"{BASE}/m/3?embed=1")
        self.assertEqual(d.dashboard_url(BASE + "/doshy", "plan", 2), f"{BASE}/doshy/?plan=2")

    def test_option_names_match_the_main_panel(self):
        self.assertEqual(
            (d.KEY_TITLE, d.KEY_ICON, d.KEY_SHOW, d.KEY_ADMIN),
            (const.CONF_TITLE, const.CONF_ICON, const.CONF_SHOW_IN_SIDEBAR, const.CONF_REQUIRE_ADMIN),
        )
        self.assertEqual(const.CONF_DASHBOARDS, "dashboards")


class Icons(unittest.TestCase):
    def test_known_unknown_and_mdi(self):
        self.assertEqual(d.mdi_icon("house", "mobile"), "mdi:home")
        self.assertEqual(d.mdi_icon("cabin", "plan"), "mdi:image-filter-hdr")
        self.assertEqual(d.mdi_icon("never-heard-of", "mobile"), "mdi:view-dashboard")
        self.assertEqual(d.mdi_icon("", "plan"), "mdi:floor-plan")
        self.assertEqual(d.mdi_icon("mdi:lamp", "plan"), "mdi:lamp")

    def test_every_mapped_icon_is_a_valid_mdi_name(self):
        for doshy, mdi in d.MDI_BY_DOSHY_ICON.items():
            with self.subTest(doshy=doshy):
                self.assertTrue(d.is_icon(mdi), mdi)
                self.assertRegex(doshy, r"^[a-z0-9-]{1,32}$")  # Doshy's own icon rule (src/lib/planIdentity.ts)

    def test_plan_icons_of_doshy_are_all_mapped(self):
        for plan_icon in ("house", "building", "garden", "office", "cabin", "garage", "studio", "shop"):
            self.assertIn(plan_icon, d.MDI_BY_DOSHY_ICON)

    def test_is_icon(self):
        self.assertTrue(d.is_icon("mdi:floor-plan"))
        for bad in ("floor-plan", "mdi:", ":x", "MDI:Home", "mdi:a:b", "mdi:a b", "", None, 5, "mdi:" + "x" * 80):
            with self.subTest(bad=bad):
                self.assertFalse(d.is_icon(bad))


class Selection(unittest.TestCase):
    def test_labels_put_mobile_first_and_mark_home(self):
        self.assertEqual(
            d.select_options(index()),
            [("m3", "Mobile dashboard: Kids"), ("m4", "Mobile dashboard: Lights"), ("p1", "3D home: Home (home plan)"), ("p2", "3D home: Cabin")],
        )

    def test_new_pick_gets_defaults_and_is_reported_added(self):
        saved, added = d.select_dashboards({}, ["m3", "p2"], index())
        self.assertEqual(added, ["m3", "p2"])
        self.assertEqual(saved["m3"], {"name": "Kids", "doshy_icon": "house", "show_in_sidebar": True, "require_admin": False})

    def test_kept_pick_keeps_its_settings_and_follows_doshy_names(self):
        before = {"m3": {"name": "Old", "doshy_icon": "", "show_in_sidebar": False, "require_admin": True, "title": "Mine"}, "m4": {"name": "Lights"}}
        saved, added = d.select_dashboards(before, ["m3", "m3", "ghost", "m99"], index())
        self.assertEqual(added, [])
        self.assertEqual(list(saved), ["m3"])  # m4 unpicked, ghost and m99 unknown
        self.assertEqual((saved["m3"]["name"], saved["m3"]["doshy_icon"], saved["m3"]["title"], saved["m3"]["require_admin"]), ("Kids", "house", "Mine", True))

    def test_settings_form_answers(self):
        base = d.new_choice(index().by_key()["m3"])
        got = d.apply_settings(base, {"title": "  Family  ", "icon": "mdi:account-group", "show_in_sidebar": False, "require_admin": True})
        self.assertEqual((got["title"], got["icon"], got["show_in_sidebar"], got["require_admin"]), ("Family", "mdi:account-group", False, True))
        cleared = d.apply_settings(got, {"show_in_sidebar": True})  # title and icon left empty: follow Doshy again
        self.assertNotIn("title", cleared)
        self.assertNotIn("icon", cleared)
        self.assertEqual(d.apply_settings(base, {"icon": "not an icon"}), {**base})

    def test_clean_saved_survives_hand_edited_options(self):
        got = d.clean_saved({"m3": {"title": 5, "icon": "x", "show_in_sidebar": "no", "require_admin": 1}, "zz": {}, "m4": "x", "p2": {"name": "Cabin"}})
        self.assertEqual(list(got), ["m3", "p2"])
        self.assertEqual(got["m3"], {"name": "mobile 3", "doshy_icon": "", "show_in_sidebar": True, "require_admin": False})
        for bad in (None, [], "x", 3):
            self.assertEqual(d.clean_saved(bad), {})


class Panels(unittest.TestCase):
    SAVED = {
        "m3": {"name": "Stale kids", "doshy_icon": "", "show_in_sidebar": True, "require_admin": False},
        "p2": {"name": "Cabin", "doshy_icon": "cabin", "show_in_sidebar": False, "require_admin": True, "title": "Weekend", "icon": "mdi:tent"},
        "m9": {"name": "Deleted", "doshy_icon": "house", "show_in_sidebar": True, "require_admin": False},
    }

    def test_follows_doshy_and_drops_what_doshy_no_longer_has(self):
        specs = {s.url_path: s for s in d.build_panel_specs(BASE, self.SAVED, index())}
        self.assertEqual(set(specs), {"doshy-m3", "doshy-p2"})
        self.assertEqual(specs["doshy-m3"], d.PanelSpec("doshy-m3", "Kids", "mdi:home", f"{BASE}/m/3?embed=1", True, False))
        self.assertEqual(specs["doshy-p2"], d.PanelSpec("doshy-p2", "Weekend", "mdi:tent", f"{BASE}/?plan=2", False, True))

    def test_without_the_index_the_last_seen_names_are_used(self):
        specs = {s.url_path: s for s in d.build_panel_specs(BASE, self.SAVED, None)}
        self.assertEqual(set(specs), {"doshy-m3", "doshy-p2", "doshy-m9"})
        self.assertEqual(specs["doshy-m3"].title, "Stale kids")
        self.assertEqual(specs["doshy-m3"].icon, "mdi:view-dashboard")  # no icon seen: the kind's fallback

    def test_renamed_in_doshy_renames_the_panel(self):
        renamed = index(mobile=[{"id": 3, "name": "Children", "icon": "baby"}])
        spec = next(s for s in d.build_panel_specs(BASE, self.SAVED, renamed) if s.url_path == "doshy-m3")
        self.assertEqual((spec.title, spec.icon), ("Children", "mdi:baby-face"))

    def test_nothing_saved_nothing_wanted(self):
        self.assertEqual(d.build_panel_specs(BASE, None, index()), [])
        self.assertEqual(d.build_panel_specs(BASE, {}, None), [])

    def test_diff(self):
        a = d.PanelSpec("doshy-m3", "Kids", "mdi:home", "u1", True, False)
        b = d.PanelSpec("doshy-p2", "Cabin", "mdi:tent", "u2", True, False)
        self.assertEqual(d.diff_panels({}, [a, b]), d.PanelDiff((a, b), ()))
        self.assertEqual(d.diff_panels({a.url_path: a, b.url_path: b}, [a, b]), d.PanelDiff((), ()))
        a2 = d.PanelSpec("doshy-m3", "Children", "mdi:home", "u1", True, False)
        self.assertEqual(d.diff_panels({a.url_path: a, b.url_path: b}, [a2]), d.PanelDiff((a2,), ("doshy-p2",)))

    def test_card_choices_list_mobile_dashboards_only(self):
        self.assertEqual(d.card_choices(index()), [{"value": "mobile:3", "label": "Kids"}, {"value": "mobile:4", "label": "Lights"}])


if __name__ == "__main__":
    unittest.main()
