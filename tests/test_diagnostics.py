"""The reasons for having no ingress address, their words and the lines the owner pastes (diagnostics.py; no Home Assistant needed beyond the stand-ins that import the package)."""

import unittest

from ha_stubs import install

install()
from custom_components.doshy import dashboards as d  # noqa: E402
from custom_components.doshy import diagnostics as g  # noqa: E402

BASE = "http://doshy.local:3000"
ING = d.IngressInfo("/api/hassio_ingress/abcdef0123456789", "a0b1c2d3_doshy")
OK = g.Probe("ok", "0.4.2", None, 2, 1)

REASONS = (
    "off",
    "not_asked",
    "index_cannot_connect",
    "index_no_index",
    "index_invalid_index",
    "not_addon",
    "supervisor_unreachable",
    "supervisor_timeout",
    "supervisor_http_401",
    "supervisor_bad_body",
    "no_ingress",
    "bad_ingress_url",
    "no_ingress_info",
)


class Reasons(unittest.TestCase):
    def test_the_reason_follows_the_state_in_a_fixed_order(self):
        self.assertEqual(g.ingress_reason(False, True, OK), "off")  # the owner's switch wins over everything
        self.assertEqual(g.ingress_reason(True, True, g.Probe("cannot_connect")), "ok")  # a kept address is used even when Doshy is down now
        self.assertEqual(g.ingress_reason(True, False, g.Probe()), "not_asked")
        self.assertEqual(g.ingress_reason(True, False, g.Probe("cannot_connect")), "index_cannot_connect")
        self.assertEqual(g.ingress_reason(True, False, g.Probe("no_index")), "index_no_index")
        self.assertEqual(g.ingress_reason(True, False, g.Probe("ok", "0.4.2", "supervisor_timeout")), "supervisor_timeout")
        self.assertEqual(g.ingress_reason(True, False, g.Probe("ok", "0.4.1")), "no_ingress_info")

    def test_only_a_reason_that_passes_by_itself_is_transient(self):
        self.assertEqual(
            {r for r in REASONS if g.is_transient(r)},
            {"not_asked", "index_cannot_connect", "supervisor_unreachable", "supervisor_timeout", "supervisor_http_401", "supervisor_bad_body"},
        )

    def test_every_reason_has_words_with_nothing_left_to_fill_in(self):
        for reason in REASONS:
            with self.subTest(reason=reason):
                got = g.explain(reason, BASE)
                self.assertTrue(got["head"] and got["text"])
                for part in got.values():
                    self.assertNotIn("{", part)
                    self.assertNotIn("}", part)
                    self.assertTrue(part.isascii())
        self.assertIsNone(g.explain("ok", BASE))
        self.assertIn(BASE, g.explain("index_cannot_connect", BASE)["head"])
        self.assertIn("supervisor_http_401", g.explain("supervisor_http_401", BASE)["head"])
        self.assertIn("older than 0.4.2", g.explain("no_ingress_info", BASE)["text"])
        self.assertIn("reason code is odd_one", g.explain("odd_one", BASE)["text"])  # a code from a newer Doshy still gets a sentence

    def test_the_detail_line_is_one_short_machine_readable_line(self):
        self.assertEqual(
            g.detail_line(True, False, "supervisor_unreachable", OK, "0.4.2"),
            "doshy: ingress=missing reason=supervisor_unreachable index=ok addon=0.4.2 integration=0.4.2",
        )
        self.assertEqual(g.detail_line(True, True, "ok", OK, None), "doshy: ingress=present reason=ok index=ok addon=0.4.2")
        self.assertEqual(g.detail_line(False, False, "off", g.Probe(), "0.4.2"), "doshy: ingress=off reason=off index=not_asked integration=0.4.2")

    def test_a_failed_question_keeps_the_version_seen_and_says_nothing_new(self):
        failed = g.probe_failed("cannot_connect", OK)
        self.assertEqual((failed.index, failed.doshy_version, failed.ingress_error, failed.mobile), ("cannot_connect", "0.4.2", None, 2))

    def test_probe_from_an_index_counts_the_kinds(self):
        index = d.parse_index({"app": "doshy", "version": "0.4.2", "mobile": [{"id": 1}], "plans": [{"id": 1}, {"id": 2}], "ingressError": "not_addon"})
        self.assertEqual(g.probe_answered(index), g.Probe("ok", "0.4.2", "not_addon", 1, 2))

    def test_the_answer_fields_hold_nothing_secret(self):
        got = g.answer_fields(BASE, True, ING, OK, "0.4.2")
        self.assertEqual((got["reason"], got["transient"], got["problem"]), ("ok", False, None))
        self.assertNotIn("abcdef0123456789", got["detail"])
        waiting = g.answer_fields(BASE, True, None, g.Probe(), "0.4.2")
        self.assertTrue(waiting["transient"])
        off = g.answer_fields(BASE, False, None, g.Probe(), "0.4.2")
        self.assertFalse(off["transient"])  # switched off: asking again changes nothing


class Report(unittest.TestCase):
    def test_the_report_starts_with_the_detail_line_and_never_prints_the_path(self):
        lines = g.report_lines(BASE, True, ING, OK, "0.4.2", [{"path": "/doshy", "bridge": True}])
        self.assertTrue(lines[0].startswith("doshy: ingress=present"))
        self.assertIn("ingress: present (add-on a0b1c2d3_doshy)", lines)
        self.assertNotIn("abcdef0123456789", "\n".join(lines))

    def test_a_missing_address_comes_with_what_to_do(self):
        lines = g.report_lines(BASE, True, None, g.Probe("ok", "0.4.1"), "0.4.2", [])
        self.assertIn("ingress: missing, Doshy did not say where Home Assistant serves it", lines)
        self.assertTrue(any(line.startswith("what to do: ") and "Update the add-on" in line for line in lines))
        self.assertIn("panels: none", lines)


if __name__ == "__main__":
    unittest.main()
