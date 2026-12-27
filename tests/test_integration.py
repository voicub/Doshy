"""The integration's own logic, run on the stand-ins of ha_stubs.py (not a real Home Assistant): how it learns where Doshy is, what it answers the card, when it asks Doshy again,
what the panels open, the diagnostics block, the file view, the options step. Run: python3 -m unittest discover -s tests"""

import asyncio
import json
import logging
import pathlib
import tempfile
import types
import unittest
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

from ha_stubs import ClientError, ConfigEntryState, FakeConnection, FakeEntry, FakeHass, FileResponse, HTTPNotFound, install

pkg = install()
from custom_components.doshy import _refresh_dashboards, _ws_config, _ws_diagnostics, async_setup, async_setup_entry, async_unload_entry  # noqa: E402
from custom_components.doshy import assets, const, dashboards, panels  # noqa: E402

BASE = "http://homeassistant.local:3000"
TOKEN = "abcdef0123456789abcdef0123456789"
INGRESS = f"/api/hassio_ingress/{TOKEN}"
SLUG = "1a2b3c4d_doshy"

INDEX = {
    "app": "doshy",
    "version": "0.4.2",
    "mobile": [{"id": 3, "name": "Kids", "icon": "house"}],
    "plans": [{"id": 1, "name": "Home", "icon": "house"}],
    "defaultPlanId": 1,
}


def answer(**changes) -> bytes:
    """The body of Doshy's /api/index."""
    return json.dumps({**INDEX, **changes}).encode()


WITH_INGRESS = {"ingress": INGRESS, "addonSlug": SLUG}


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def make(options=None, doshy=None, clock=None):
    """A PanelSync on a fake Home Assistant whose Doshy answers ``doshy`` (a body, a status, an exception, or a function of the url)."""
    hass = FakeHass()
    entry = FakeEntry(BASE, options)
    hass.entries.append(entry)
    box = {"outcome": doshy if doshy is not None else answer()}
    hass.doshy = lambda url: box["outcome"](url) if callable(box["outcome"]) else box["outcome"]
    clock = clock or Clock()
    sync = panels.PanelSync(hass, entry, "0.4.2", clock)
    entry.runtime_data = sync
    return hass, entry, sync, box, clock


class Learning(unittest.IsolatedAsyncioTestCase):
    async def test_an_add_on_that_could_not_read_the_supervisor_leaves_the_card_without_ingress_and_says_why(self):
        # the 0.4.1 add-on: the index has no ingress and no reason (it threw the Supervisor's answer away)
        hass, entry, sync, box, clock = make()
        await sync.async_load()
        await sync.async_refresh()
        got = sync.answer()
        self.assertFalse(got["ingress"])
        self.assertEqual(got["url"], BASE)
        self.assertEqual(got["reason"], "no_ingress_info")
        self.assertIn("older than 0.4.2", got["problem"]["text"])
        self.assertEqual(got["detail"], "doshy: ingress=missing reason=no_ingress_info index=ok addon=0.4.2 integration=0.4.2")
        self.assertFalse(got["transient"])  # nothing changes within a minute: no point in the card asking again

    async def test_the_reason_doshy_gives_reaches_the_card(self):
        for code, transient in (("not_addon", False), ("supervisor_unreachable", True), ("supervisor_http_401", True), ("no_ingress", False), ("bad_ingress_url", False)):
            with self.subTest(code=code):
                hass, entry, sync, box, clock = make(doshy=answer(ingressError=code))
                await sync.async_refresh()
                got = sync.answer()
                self.assertEqual((got["reason"], got["transient"]), (code, transient))
                self.assertIn(code if code.startswith("supervisor") else "", got["detail"])
                self.assertIsNotNone(got["problem"])

    async def test_learns_the_ingress_path_stores_it_and_a_restart_knows_it_before_asking(self):
        hass, entry, sync, box, clock = make(doshy=answer(**WITH_INGRESS))
        await sync.async_refresh()
        got = sync.answer()
        self.assertEqual((got["url"], got["ingress"], got["slug"], got["reason"], got["problem"]), (INGRESS, True, SLUG, "ok", None))
        self.assertEqual(hass.stored["doshy.ingress"], {"url": BASE, "path": INGRESS, "slug": SLUG})
        # Home Assistant restarts and Doshy is not up yet: the card still gets the path
        again = panels.PanelSync(hass, entry, "0.4.2", clock)
        await again.async_load()
        self.assertEqual(again.answer()["url"], INGRESS)

    async def test_the_panels_open_the_bridge_page_before_during_and_after_the_answer(self):
        hass, entry, sync, box, clock = make(options={"dashboards": {"m3": {"name": "Kids", "doshy_icon": "", "show_in_sidebar": True, "require_admin": False}}})
        sync.apply_saved()  # registered at start-up, before Doshy was asked
        before = {path: p["config"]["url"] for path, p in hass.panels.items()}
        box["outcome"] = answer(**WITH_INGRESS)
        await sync.async_refresh()
        after = {path: p["config"]["url"] for path, p in hass.panels.items()}
        self.assertEqual(before, after)
        self.assertEqual(set(after), {"doshy", "doshy-m3", "doshy-diagnostics"})
        self.assertEqual(parse_qs(urlsplit(after["doshy-m3"]).query)["path"], ["/m/3?embed=1"])
        self.assertTrue(all(url.startswith("/doshy-card/open.html") for url in after.values()))
        self.assertNotIn(TOKEN, json.dumps(after))

    async def test_the_diagnostics_panel_is_hidden_and_for_administrators(self):
        hass, entry, sync, box, clock = make()
        sync.apply_saved()
        panel = hass.panels["doshy-diagnostics"]
        self.assertEqual(panel["config"]["url"], "/doshy-card/open.html?diagnose=1")
        self.assertIsNone(panel["sidebar_title"])
        self.assertTrue(panel["require_admin"])

    async def test_with_ingress_switched_off_the_panels_use_the_address_and_nothing_is_asked_for_the_card(self):
        hass, entry, sync, box, clock = make(options={"use_ingress": False, "dashboards": {"m3": {"name": "Kids", "doshy_icon": "", "show_in_sidebar": True, "require_admin": False}}}, doshy=answer(**WITH_INGRESS))
        sync.apply_saved()
        self.assertEqual(hass.panels["doshy"]["config"]["url"], BASE)
        self.assertEqual(hass.panels["doshy-m3"]["config"]["url"], f"{BASE}/m/3?embed=1")
        got = await sync.async_answer()
        self.assertEqual((got["ingress"], got["reason"], got["url"], got["transient"]), (False, "off", BASE, False))
        self.assertIn("switched off", got["problem"]["head"])
        self.assertEqual(hass.fetches, [])


class AskingNow(unittest.IsolatedAsyncioTestCase):
    async def test_the_card_asking_before_the_first_refresh_makes_the_integration_ask_doshy_now_with_a_short_wait(self):
        hass, entry, sync, box, clock = make(doshy=answer(**WITH_INGRESS))
        got = await sync.async_answer()  # nothing asked yet: not_asked
        self.assertTrue(got["ingress"])
        self.assertEqual(got["url"], INGRESS)
        self.assertEqual(hass.fetches, [(f"{BASE}/api/index", panels.ASK_TIMEOUT)])
        self.assertLess(panels.ASK_TIMEOUT, 10)

    async def test_it_is_not_asked_again_within_ten_seconds_unless_the_card_says_try_again(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("down"))
        await sync.async_answer()
        self.assertEqual(len(hass.fetches), 1)
        clock.advance(panels.ASK_MIN_AGE - 1)
        await sync.async_answer()
        self.assertEqual(len(hass.fetches), 1)
        clock.advance(2)
        await sync.async_answer()
        self.assertEqual(len(hass.fetches), 2)
        await sync.async_answer(force=True)  # the button: a moment later is too soon even for it
        self.assertEqual(len(hass.fetches), 2)
        clock.advance(panels.FORCE_MIN_AGE)
        await sync.async_answer(force=True)
        self.assertEqual(len(hass.fetches), 3)

    async def test_callers_that_arrive_together_share_one_question(self):
        hass, entry, sync, box, clock = make(doshy=answer(**WITH_INGRESS))
        got = await asyncio.gather(*(sync.async_answer() for _ in range(5)))
        self.assertEqual(len(hass.fetches), 1)
        self.assertTrue(all(g["ingress"] for g in got))

    async def test_a_settled_reason_is_not_asked_again_unless_forced(self):
        hass, entry, sync, box, clock = make(doshy=answer(ingressError="not_addon"))
        await sync.async_refresh()
        clock.advance(60)
        got = await sync.async_answer()
        self.assertEqual((got["reason"], len(hass.fetches)), ("not_addon", 1))
        box["outcome"] = answer(**WITH_INGRESS)
        got = await sync.async_answer(force=True)
        self.assertEqual((got["reason"], got["url"]), ("ok", INGRESS))

    async def test_an_add_on_updated_meanwhile_is_noticed_by_the_next_page_load(self):
        hass, entry, sync, box, clock = make()  # 0.4.1: no ingress, no reason
        await sync.async_refresh()
        self.assertEqual(sync.answer()["reason"], "no_ingress_info")
        box["outcome"] = answer(**WITH_INGRESS)  # the owner updated the add-on
        clock.advance(panels.ASK_MIN_AGE + 1)
        got = await sync.async_answer()
        self.assertEqual(got["url"], INGRESS)

    async def test_nothing_is_asked_when_the_address_is_known_already(self):
        hass, entry, sync, box, clock = make()
        hass.stored["doshy.ingress"] = {"url": BASE, "path": INGRESS, "slug": SLUG}
        await sync.async_load()
        got = await sync.async_answer()
        self.assertEqual((got["url"], got["ingress"], hass.fetches), (INGRESS, True, []))


class Retrying(unittest.IsolatedAsyncioTestCase):
    async def test_doshy_not_up_yet_is_asked_again_after_5_10_20_35_50_seconds_then_left_to_the_ten_minute_check(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("starting"))
        delays = []
        with self.assertLogs(LOGGER, level="INFO"):
            await sync.async_refresh()
            for _ in range(8):
                pending = [item for item in hass.later if not item["cancelled"]]
                if not pending:
                    break
                delays.append(pending[-1]["delay"])
                hass.later.remove(pending[-1])
                await pending[-1]["action"](None)
        self.assertEqual(delays, [5, 10, 20, 35, 50])
        self.assertEqual(len(hass.fetches), 6)

    async def test_the_retry_finds_the_add_on_once_it_is_up_and_stops_retrying(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("starting"))
        await sync.async_refresh()
        self.assertEqual(sync.answer()["reason"], "index_cannot_connect")
        self.assertTrue(sync.answer()["transient"])
        box["outcome"] = answer(**WITH_INGRESS)
        (item,) = [i for i in hass.later if not i["cancelled"]]
        hass.later.remove(item)  # it has gone off
        await item["action"](None)
        self.assertEqual(sync.answer()["url"], INGRESS)
        self.assertEqual([i for i in hass.later if not i["cancelled"]], [])

    async def test_a_slow_supervisor_is_retried_and_the_kept_address_survives_it(self):
        hass, entry, sync, box, clock = make(doshy=answer(**WITH_INGRESS))
        await sync.async_refresh()
        self.assertEqual(sync.answer()["url"], INGRESS)
        box["outcome"] = answer(ingressError="supervisor_timeout")
        for _ in range(4):
            await sync.async_refresh()
        got = sync.answer()
        self.assertEqual((got["ingress"], got["url"]), (True, INGRESS))  # a Supervisor that does not answer says nothing about the address
        self.assertEqual([i for i in hass.later if not i["cancelled"]], [])  # known: no need to ask soon

    async def test_a_slow_supervisor_before_anything_was_known_is_asked_again_soon(self):
        hass, entry, sync, box, clock = make(doshy=answer(ingressError="supervisor_timeout"))
        await sync.async_refresh()
        self.assertEqual(sync.answer()["reason"], "supervisor_timeout")
        self.assertEqual([i["delay"] for i in hass.later if not i["cancelled"]], [5])

    async def test_a_settled_answer_asks_nobody_to_come_back(self):
        for body in (answer(ingressError="not_addon"), answer()):
            hass, entry, sync, box, clock = make(doshy=body)
            await sync.async_refresh()
            self.assertEqual([i for i in hass.later if not i["cancelled"]], [])

    async def test_unloading_cancels_the_retry_and_a_late_answer_does_not_bring_panels_back(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("starting"))
        sync.apply_saved()
        await sync.async_refresh()
        self.assertEqual(len([i for i in hass.later if not i["cancelled"]]), 1)
        sync.remove_all()
        self.assertTrue(all(i["cancelled"] for i in hass.later))
        self.assertEqual(hass.panels, {})
        box["outcome"] = answer(**WITH_INGRESS)
        await sync.async_refresh()
        self.assertEqual(hass.panels, {})


LOGGER = "custom_components.doshy.panels"
DASHBOARDS = {"dashboards": {"m3": {"name": "Kids", "doshy_icon": "", "show_in_sidebar": True, "require_admin": False}}}


def pending(hass):
    return [i for i in hass.later if not i["cancelled"]]


async def fire(hass):
    """Let the one pending timer go off (what Home Assistant does after its delay)."""
    (item,) = pending(hass)
    hass.later.remove(item)
    await item["action"](None)
    return item["delay"]


def said(logs, minimum=logging.INFO):
    """(level, text) of what was logged at ``minimum`` or above."""
    return [(r.levelname, r.getMessage()) for r in logs.records if r.levelno >= minimum]


class Outage(unittest.IsolatedAsyncioTestCase):
    """Doshy (the add-on) is not ready when Home Assistant starts: asked again with backoff, said once at the right level, quiet afterwards."""

    def test_the_delays_are_5_10_20_35_50_seconds_about_two_minutes_then_every_ten_minutes(self):
        self.assertEqual(const.RETRY_DELAYS, (5, 10, 20, 35, 50))
        self.assertEqual(sum(const.RETRY_DELAYS), 120)
        self.assertEqual(const.REFRESH_MINUTES, 10)

    async def test_not_ready_then_ready_on_the_third_retry_says_so_at_info_registers_the_panels_and_resets_the_schedule(self):
        hass, entry, sync, box, clock = make(options=DASHBOARDS, doshy=ClientError("refused"))
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
            self.assertEqual([await fire(hass) for _ in range(2)], [5, 10])
            self.assertEqual(hass.panels, {})
            self.assertEqual([i["delay"] for i in pending(hass)], [20])
            box["outcome"] = answer(**WITH_INGRESS)
            await fire(hass)
        self.assertEqual(
            said(logs),
            [
                ("INFO", "Doshy is not ready yet (cannot_connect); trying again in 5 s (attempt 1 of 5)"),
                ("INFO", "Doshy is not ready yet (cannot_connect); trying again in 10 s (attempt 2 of 5)"),
                ("INFO", "Doshy is not ready yet (cannot_connect); trying again in 20 s (attempt 3 of 5)"),
                ("INFO", "Doshy answers again; sidebar entries refreshed"),
            ],
        )
        self.assertEqual(set(hass.panels), {"doshy", "doshy-m3", "doshy-diagnostics"})
        self.assertEqual(sync.answer()["url"], INGRESS)
        self.assertEqual(pending(hass), [])
        # the schedule starts again from the beginning at the next outage
        box["outcome"] = ClientError("gone")
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
        self.assertEqual(said(logs), [("INFO", "Doshy is not ready yet (cannot_connect); trying again in 5 s (attempt 1 of 5)")])

    async def test_five_failures_give_one_warning_then_the_ten_minute_check_asks_quietly_and_an_answer_says_so_once(self):
        hass, entry, sync, box, clock = make(options=DASHBOARDS, doshy=ClientError("refused"))
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
            delays = []
            while pending(hass):
                delays.append(await fire(hass))
            self.assertEqual(delays, [5, 10, 20, 35, 50])
            for _ in range(3):  # the interval: every ten minutes
                clock.advance(600)
                await sync.async_refresh()
        loud = said(logs)
        self.assertEqual(len(loud), 6)  # five "not ready yet" and the warning, nothing more
        self.assertEqual(loud[-1], ("WARNING", "Doshy did not answer after 5 tries (cannot_connect); the sidebar entries stay as they are. Trying again every 10 minutes"))
        self.assertEqual([lvl for lvl, _ in loud].count("WARNING"), 1)
        quiet = [text for lvl, text in said(logs, logging.DEBUG) if lvl == "DEBUG" and text.startswith("Doshy still")]
        self.assertEqual(quiet, ["Doshy still does not answer (cannot_connect); trying again at the next 10-minute check"] * 3)
        self.assertEqual(pending(hass), [])  # no timer after the retries: the interval is the cadence
        box["outcome"] = answer(**WITH_INGRESS)
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
        self.assertEqual(said(logs), [("INFO", "Doshy answers again; sidebar entries refreshed")])
        with self.assertNoLogs(LOGGER, level="INFO"):  # one recovery line only
            await sync.async_refresh()
        box["outcome"] = ClientError("gone again")  # a later outage starts over: 5 s, and its own warning after five tries
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
        self.assertEqual([i["delay"] for i in pending(hass)], [5])

    async def test_an_answer_that_will_not_get_better_is_not_retried_and_keeps_todays_message(self):
        for outcome, code in ((404, "no_index"), (401, "invalid_index"), (403, "invalid_index"), (b"<html>not doshy</html>", "invalid_index")):
            with self.subTest(code=code, outcome=outcome):
                hass, entry, sync, box, clock = make(options=DASHBOARDS, doshy=outcome)
                with self.assertLogs(LOGGER, level="DEBUG") as logs:
                    await sync.async_refresh()
                    await sync.async_refresh()
                self.assertEqual(pending(hass), [])
                self.assertEqual(
                    said(logs, logging.WARNING),
                    [("WARNING", f"Doshy not refreshed ({code}); the sidebar entries stay as they are")],  # once, the second time is DEBUG
                )
                self.assertEqual(sync.probe.index, code)

    async def test_a_proxy_or_a_busy_doshy_answering_not_ready_is_retried_like_no_answer(self):
        for status in (408, 429, 500, 502, 503, 504):
            with self.subTest(status=status):
                hass, entry, sync, box, clock = make(doshy=status)
                with self.assertLogs(LOGGER, level="DEBUG"):
                    await sync.async_refresh()
                self.assertEqual([i["delay"] for i in pending(hass)], [5])
                self.assertEqual(sync.probe.index, "cannot_connect")

    async def test_unloading_cancels_the_pending_timer_and_nothing_is_planned_after_it(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("refused"))
        with self.assertLogs(LOGGER, level="DEBUG"):
            await sync.async_refresh()
            await fire(hass)
            self.assertEqual(len(pending(hass)), 1)
            sync.remove_all()
            self.assertEqual(pending(hass), [])
            await sync.async_refresh()  # a question that was on its way when the entry was unloaded
        self.assertEqual(pending(hass), [])

    async def test_a_second_request_while_a_retry_is_pending_does_not_start_a_second_loop_or_hurry_the_first(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("refused"))
        entry.state = ConfigEntryState.LOADED  # the service only asks entries that are loaded
        call = types.SimpleNamespace(hass=hass)
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
            (first,) = pending(hass)
            await sync.async_refresh()  # the ten-minute interval
            await _refresh_dashboards(call)  # the doshy.refresh_dashboards service
            await sync.async_answer(force=True)  # the card's button
            await asyncio.gather(sync.async_refresh(), sync.async_refresh())  # two at once
        self.assertEqual(pending(hass), [first])
        self.assertFalse(first["cancelled"])
        self.assertEqual(first["delay"], 5)
        self.assertEqual(len(said(logs)), 1)  # one "trying again", not one per request
        self.assertEqual(await fire(hass), 5)
        self.assertEqual([i["delay"] for i in pending(hass)], [10])  # the schedule went on from where it was

    async def test_a_good_answer_from_the_service_while_a_retry_is_pending_ends_the_loop_and_says_so(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("refused"))
        call = types.SimpleNamespace(hass=hass)
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
            await fire(hass)
            box["outcome"] = answer(**WITH_INGRESS)
            await _refresh_dashboards(call)
        self.assertEqual(pending(hass), [])
        self.assertEqual(said(logs)[-1], ("INFO", "Doshy answers again; sidebar entries refreshed"))
        box["outcome"] = ClientError("gone")
        with self.assertLogs(LOGGER, level="DEBUG"):
            await sync.async_refresh()
        self.assertEqual([i["delay"] for i in pending(hass)], [5])

    async def test_a_slow_supervisor_is_retried_at_debug_and_never_warns(self):
        hass, entry, sync, box, clock = make(options=DASHBOARDS, doshy=answer(ingressError="supervisor_timeout"))
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
            while pending(hass):
                await fire(hass)
            await sync.async_refresh()
        self.assertEqual(said(logs), [])
        self.assertEqual(len(hass.fetches), 7)  # the first question, five retries, the ten-minute check

    async def test_a_slow_supervisor_that_used_up_its_retries_does_not_spoil_the_schedule_of_a_later_real_outage(self):
        hass, entry, sync, box, clock = make(options=DASHBOARDS, doshy=answer(ingressError="supervisor_timeout"))
        with self.assertLogs(LOGGER, level="DEBUG") as logs:
            await sync.async_refresh()
            while pending(hass):
                await fire(hass)
            self.assertEqual(said(logs), [])
            box["outcome"] = ClientError("refused")  # Doshy itself goes down before the ingress problem cleared
            clock.advance(600)
            await sync.async_refresh()
            self.assertEqual([i["delay"] for i in pending(hass)], [5])  # the quick retries start from the beginning
            delays = [await fire(hass)]
            while pending(hass):
                delays.append(await fire(hass))
            self.assertEqual(delays, [5, 10, 20, 35, 50])
            box["outcome"] = answer(**WITH_INGRESS)
            await sync.async_refresh()
        loud = said(logs)
        self.assertEqual([lvl for lvl, _ in loud].count("WARNING"), 1)
        self.assertEqual(loud[-2], ("WARNING", "Doshy did not answer after 5 tries (cannot_connect); the sidebar entries stay as they are. Trying again every 10 minutes"))
        self.assertEqual(loud[-1], ("INFO", "Doshy answers again; sidebar entries refreshed"))
        self.assertEqual(len([1 for _, text in loud if text == "Doshy answers again; sidebar entries refreshed"]), 1)
        self.assertEqual(pending(hass), [])


class Wiring(unittest.IsolatedAsyncioTestCase):
    async def test_setup_serves_the_files_registers_the_questions_and_the_module_with_the_version(self):
        hass = FakeHass()
        await async_setup(hass, {})
        self.assertEqual(len(hass.views), 1)
        self.assertIsInstance(hass.views[0], assets.CardFilesView)
        self.assertEqual({c.__name__ for c in hass.commands}, {"_ws_config", "_ws_diagnostics", "_ws_index", "_ws_card_defaults"})
        entry = FakeEntry(BASE)
        hass.entries.append(entry)
        hass.doshy = lambda url: answer(**WITH_INGRESS)
        self.assertTrue(await async_setup_entry(hass, entry))
        self.assertEqual(hass.extra_js, {"/doshy-card/doshy-card.js?v=0.4.2", "/doshy-card/cards/doshy-cards.js?v=0.4.2"})  # the iframe card and the native cards
        await asyncio.gather(*entry.background)  # the refresh right after setup
        self.assertEqual(entry.runtime_data.answer()["url"], INGRESS)
        self.assertEqual(len(hass.intervals), 1)
        self.assertEqual(hass.intervals[0][1], timedelta(minutes=const.REFRESH_MINUTES))  # the slow cadence after the retries
        self.assertTrue(await async_unload_entry(hass, entry))
        self.assertEqual((hass.panels, hass.extra_js), ({}, set()))

    async def test_the_websocket_answer_asks_doshy_when_it_knows_nothing_and_passes_refresh_on(self):
        hass, entry, sync, box, clock = make(doshy=answer(**WITH_INGRESS))
        connection = FakeConnection()
        await _ws_config(hass, connection, {"id": 1, "type": "doshy/config", "refresh": False})
        self.assertEqual(connection.errors, [])
        self.assertEqual(connection.results[0]["url"], INGRESS)
        self.assertEqual(connection.results[0]["integration"], "0.4.2")
        self.assertEqual(set(connection.results[0]), {"url", "ingress", "direct", "slug", "use_ingress", "reason", "transient", "index", "doshy_version", "integration", "problem", "detail"})
        self.assertNotIn(TOKEN, connection.results[0]["detail"])
        self.assertEqual(_ws_config.ws_schema["refresh"], bool)

    async def test_the_websocket_answer_before_the_entry_is_up_is_an_error_the_card_waits_out(self):
        hass = FakeHass()
        connection = FakeConnection()
        await _ws_config(hass, connection, {"id": 1, "type": "doshy/config", "refresh": False})
        self.assertEqual(connection.errors, [("not_found", "Doshy is not set up")])
        entry = FakeEntry(BASE)  # an entry whose setup has not got as far as making its sync
        hass.entries.append(entry)
        connection = FakeConnection()
        await _ws_config(hass, connection, {"id": 2, "type": "doshy/config", "refresh": False})
        self.assertEqual(connection.errors, [("not_found", "Doshy is not set up")])

    async def test_diagnostics_are_for_administrators_ask_now_and_never_print_the_token(self):
        self.assertTrue(_ws_diagnostics.ws_admin)
        hass, entry, sync, box, clock = make(doshy=answer(**WITH_INGRESS), options={"dashboards": {"m3": {"name": "Kids", "doshy_icon": "", "show_in_sidebar": True, "require_admin": False}}})
        sync.apply_saved()
        connection = FakeConnection()
        await _ws_diagnostics(hass, connection, {"id": 1, "type": "doshy/diagnostics"})
        (result,) = connection.results
        text = "\n".join(result["lines"])
        self.assertTrue(result["lines"][0].startswith("doshy: ingress=present reason=ok index=ok"))
        self.assertIn("ingress: present (add-on 1a2b3c4d_doshy)", text)
        self.assertIn("panels: /doshy (bridge), /doshy-diagnostics (bridge), /doshy-m3 (bridge)", text)
        self.assertIn("index: ok (Doshy 0.4.2, 1 mobile dashboards, 1 plans)", text)
        self.assertNotIn(TOKEN, text)
        self.assertEqual(len(hass.fetches), 1)

    async def test_diagnostics_of_a_doshy_that_cannot_be_reached_say_what_to_check(self):
        hass, entry, sync, box, clock = make(doshy=ClientError("down"))
        got = await sync.async_diagnose()
        text = "\n".join(got["lines"])
        self.assertIn("index: cannot_connect", text)
        self.assertIn(f"Home Assistant cannot reach Doshy at {BASE}", text)
        self.assertIn("reason=index_cannot_connect", got["lines"][0])


class Files(unittest.IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmp.name).resolve() / "www"
        (self.root / "cards").mkdir(parents=True)
        (self.root / "doshy-card.js").write_text("export {}")
        (self.root / "cards" / "doshy-lights.js").write_text("export {}")
        (pathlib.Path(self.tmp.name) / "secret.txt").write_text("secret")
        self.addCleanup(self.tmp.cleanup)

    def test_resolve_stays_inside_the_folder(self):
        self.assertEqual(assets.resolve(self.root, "doshy-card.js"), self.root / "doshy-card.js")
        self.assertEqual(assets.resolve(self.root, "cards/doshy-lights.js"), self.root / "cards" / "doshy-lights.js")
        for bad in ("", "cards", "../secret.txt", "cards/../../secret.txt", "/etc/passwd", "missing.js", "doshy-card.js\x00.png"):
            with self.subTest(bad=bad):
                self.assertIsNone(assets.resolve(self.root, bad))

    def test_a_link_out_of_the_folder_is_not_followed(self):
        link = self.root / "leak.txt"
        try:
            link.symlink_to(pathlib.Path(self.tmp.name) / "secret.txt")
        except OSError:
            self.skipTest("no symlinks here")
        self.assertIsNone(assets.resolve(self.root, "leak.txt"))

    async def test_every_answer_says_no_cache_and_a_missing_file_is_404(self):
        view = assets.CardFilesView(FakeHass(), self.root)
        self.assertEqual(view.url, "/doshy-card/{path:.*}")
        self.assertFalse(view.requires_auth)
        response = await view.get(object(), "doshy-card.js")
        self.assertIsInstance(response, FileResponse)
        self.assertEqual(response.headers, {"Cache-Control": "no-cache"})
        self.assertEqual(response.path, self.root / "doshy-card.js")
        with self.assertRaises(HTTPNotFound):
            await view.get(object(), "../secret.txt")

    def test_the_view_covers_the_real_www_folder(self):
        www = pathlib.Path(pkg.__file__).parent / "www"
        for name in ("doshy-card.js", "doshy-address.js", "doshy-open.js", "open.html"):
            self.assertIsNotNone(assets.resolve(www.resolve(), name), name)


class OptionsStep(unittest.IsolatedAsyncioTestCase):
    async def test_the_diagnostics_step_shows_the_block_and_saves_nothing(self):
        from custom_components.doshy import config_flow

        hass, entry, sync, box, clock = make(doshy=answer(**WITH_INGRESS))
        entry.runtime_data = sync
        flow = config_flow.DoshyOptionsFlow()
        flow.config_entry = entry
        menu = await flow.async_step_init()
        self.assertEqual(menu["menu_options"], ["main", "dashboards", "cards", "diagnostics"])
        form = await flow.async_step_diagnostics()
        self.assertEqual(form["type"], "form")
        self.assertEqual(form["step_id"], "diagnostics")
        self.assertIn("doshy: ingress=present", form["description_placeholders"]["report"])
        self.assertEqual(form["description_placeholders"]["page"], "/doshy-diagnostics")
        done = await flow.async_step_diagnostics({})
        self.assertEqual((done["type"], done["data"]), ("create_entry", {}))

    async def test_without_a_running_integration_it_says_so(self):
        from custom_components.doshy import config_flow

        flow = config_flow.DoshyOptionsFlow()
        flow.config_entry = FakeEntry(BASE)
        self.assertEqual((await flow.async_step_diagnostics())["reason"], "not_loaded")


class Texts(unittest.TestCase):
    def test_strings_cover_the_new_step_and_placeholders(self):
        strings = json.loads((pathlib.Path(pkg.__file__).parent / "strings.json").read_text())
        step = strings["options"]["step"]["diagnostics"]
        self.assertIn("{report}", step["description"])
        self.assertIn("{page}", step["description"])
        self.assertIn("diagnostics", strings["options"]["step"]["init"]["menu_options"])
        self.assertIn("not_loaded", strings["options"]["abort"])

    def test_the_constants_the_card_and_the_bridge_rely_on(self):
        self.assertEqual(const.DIAGNOSE_URL_PATH, "doshy-diagnostics")
        self.assertEqual(const.WS_DIAGNOSTICS, "doshy/diagnostics")
        self.assertEqual(dashboards.BRIDGE_PATH, f"{const.CARD_URL_BASE}/open.html")


if __name__ == "__main__":
    unittest.main()
