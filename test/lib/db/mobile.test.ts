import assert from "node:assert/strict";
import { test } from 'vitest';
import { MAX_MOBILE, allCards, cleanMobileDashboard } from "@/lib/mobile";
import { createDashboard, parseCreateBody, softDeleteDashboard } from "@/lib/db/dashboards";
import { HttpError } from "@/core/services/http/http.errors";
import {
  MOBILE_UNDO_WINDOW_MS,
  createMobile,
  duplicateMobile,
  getMobile,
  listMobile,
  parseMobileCreate,
  parseMobileId,
  parseMobilePatch,
  purgeMobile,
  putMobile,
  requireConfirm,
  setMobileOrder,
  siteIndex,
  softDeleteMobile,
  undeleteMobile,
} from "@/lib/db/mobile";
import { putPlan } from "@/lib/db/plans";
import { tempDb } from "@test/core/services/db/test-db.harness";

const refused = (status: number, code?: string) => (e: unknown) => e instanceof HttpError && e.status === status && (code === undefined || e.code === code);
const make = (db: Parameters<typeof createMobile>[0], body: unknown = {}, now = 1000) => createMobile(db, parseMobileCreate(body), now);
const save = (db: Parameters<typeof putMobile>[0], id: number, rev: number, body: object, now = 2000) => {
  const { baseRev, patch } = parseMobilePatch({ baseRev: rev, ...body });
  return putMobile(db, id, baseRev, patch, now);
};

test("a new dashboard starts at revision 1 from a template with a unique name", () => {
  const t = tempDb();
  const a = make(t.db, { template: "overview" });
  const b = make(t.db, { template: "overview" });
  assert.deepEqual([a.name, b.name, a.rev, a.columns, a.icon, a.planId], ["Overview", "Overview 2", 1, 2, "house", null]);
  assert.ok(allCards(a).length > 3 && allCards(a).every((c) => c.id) && a.tabs.length === 1 && a.tabs[0].name === "Overview");
  assert.deepEqual(listMobile(t.db).map((d) => [d.id, d.cards]), [[a.id, allCards(a).length], [b.id, allCards(b).length]]);
  assert.throws(() => parseMobileCreate({ template: "nope" }), refused(400));
  assert.throws(() => parseMobileCreate({ name: "  " }), refused(400));
  assert.throws(() => make(t.db, { planId: 99 }), refused(404));
  assert.throws(() => make(t.db, { haConnection: "abcdef123456" }), refused(400));
  t.cleanup();
});

test("a linked plan's rooms fill the Rooms card; deleting the plan unlinks it", () => {
  const t = tempDb();
  const p = createDashboard(t.db, parseCreateBody({ name: "Flat" }), 1000);
  putPlan(t.db, p.id, { json: JSON.stringify({ walls: [], openings: [], rooms: [{ id: "k", name: "Kitchen" }, { nope: 1 }], items: [] }), baseRev: 0, format: 1 }, 1000);
  const d = make(t.db, { template: "rooms", planId: p.id });
  assert.deepEqual(allCards(d)[0].roomIds, ["k"]);
  assert.equal(d.planId, p.id);
  softDeleteDashboard(t.db, p.id, 2000);
  assert.equal(getMobile(t.db, d.id).planId, null, "a deleted plan no longer counts as linked");
  t.cleanup();
});

test("saving needs the latest revision; a stale one gets the server's copy and writes nothing", () => {
  const t = tempDb();
  const d = make(t.db, { template: "blank" });
  const tabs = [{ id: "main", name: "Main", icon: "house", cards: [{ kind: "lights", entities: ["light.a"] }, { kind: "bogus" }] }, { id: "e", name: "Energy", icon: "lightning", cards: [{ kind: "energyflow" }] }];
  const r = save(t.db, d.id, 1, { name: "  Phone <i>  ", columns: 3, tabs, layout: "split", motion: "calm", style: { padding: 20, glass: true, glow: 2 }, accent: "pink", density: "compact", view: "both" });
  assert.ok(r.ok && r.changed && r.dashboard.rev === 2);
  assert.deepEqual([r.dashboard.name, r.dashboard.columns, r.dashboard.accent, r.dashboard.density, r.dashboard.view, r.dashboard.tabs.map((x) => x.cards.map((c) => c.kind))], ["Phone i", 3, "pink", "compact", "both", [["lights"], ["energyflow"]]]);
  assert.deepEqual([r.dashboard.layout, r.dashboard.motion, r.dashboard.style.padding, r.dashboard.style.glow, r.dashboard.style.gap], ["split", "calm", 20, 2, 10]);
  assert.deepEqual(getMobile(t.db, d.id).tabs, r.dashboard.tabs, "the tabs are stored, not re-made on read");
  const stale = save(t.db, d.id, 1, { name: "Mine" });
  assert.ok(!stale.ok && stale.server.rev === 2 && stale.server.name === "Phone i");
  assert.equal(getMobile(t.db, d.id).name, "Phone i");
  const same = save(t.db, d.id, 2, { name: "Phone i", columns: 3 }, 9999);
  assert.ok(same.ok && !same.changed && same.dashboard.rev === 2 && same.dashboard.updatedAt === 2000, "no change keeps the revision");
  t.cleanup();
});

test("bad save bodies are refused", () => {
  const bads = [null, {}, { baseRev: -1 }, { baseRev: "1" }, { baseRev: 1, columns: 9 }, { baseRev: 1, icon: "Bad Icon" }, { baseRev: 1, accent: "red" }, { baseRev: 1, view: "grid" }, { baseRev: 1, tabs: "x" }, { baseRev: 1, tabs: [] }, { baseRev: 1, tabs: [null] }, { baseRev: 1, layout: "grid" }, { baseRev: 1, motion: "wild" }, { baseRev: 1, style: [] }, { baseRev: 1, style: null }, { baseRev: 1, name: "" }, { baseRev: 1, planId: 0 }, { baseRev: 1, haConnection: "x" }];
  for (const bad of bads) {
    assert.throws(() => parseMobilePatch(bad), refused(400), JSON.stringify(bad));
  }
  assert.throws(() => requireConfirm({}), refused(400));
  assert.doesNotThrow(() => requireConfirm({ confirm: true }));
  assert.throws(() => parseMobileId("0"), refused(404));
  assert.throws(() => parseMobileId("1x"), refused(404));
});

test("delete is soft for a week, undo brings it back at the end, purge removes it for good", () => {
  const t = tempDb();
  const a = make(t.db, { name: "A" });
  const b = make(t.db, { name: "B" });
  softDeleteMobile(t.db, a.id, 5000);
  assert.deepEqual(listMobile(t.db).map((d) => d.name), ["B"]);
  assert.throws(() => getMobile(t.db, a.id), refused(404));
  assert.throws(() => save(t.db, a.id, 1, { name: "x" }), refused(404));
  assert.equal(undeleteMobile(t.db, a.id, 6000).name, "A");
  assert.deepEqual(listMobile(t.db).map((d) => d.name), ["B", "A"]);
  softDeleteMobile(t.db, b.id, 7000);
  assert.throws(() => undeleteMobile(t.db, b.id, 7000 + MOBILE_UNDO_WINDOW_MS + 1), refused(410));
  assert.equal(purgeMobile(t.db, 7000 + MOBILE_UNDO_WINDOW_MS + 1), 1);
  assert.throws(() => undeleteMobile(t.db, b.id), refused(404));
  t.cleanup();
});

test("order, duplicate and the limit", () => {
  const t = tempDb();
  const [a, b, c] = ["A", "B", "C"].map((name) => make(t.db, { name }));
  setMobileOrder(t.db, [c.id, 999, a.id]);
  assert.deepEqual(listMobile(t.db).map((d) => d.name), ["C", "A", "B"]);
  const full = make(t.db, { template: "overview", name: "Full" });
  save(t.db, full.id, 1, { accent: "cyan" });
  const copy = duplicateMobile(t.db, full.id, 3000);
  assert.deepEqual([copy.name, copy.rev, copy.accent, allCards(copy).length, copy.layout, copy.style], ["Full copy", 1, "cyan", allCards(full).length, full.layout, full.style]);
  assert.equal(duplicateMobile(t.db, full.id).name, "Full copy 2");
  assert.equal(listMobile(t.db).at(-1)?.name, "Full copy 2");
  void b;
  while (listMobile(t.db).length < MAX_MOBILE) make(t.db);
  assert.throws(() => make(t.db), refused(409, "too_many"));
  assert.throws(() => duplicateMobile(t.db, a.id), refused(409, "too_many"));
  t.cleanup();
});

test("a damaged config still opens, with one empty tab", () => {
  const t = tempDb();
  const d = make(t.db, { template: "overview" });
  t.db.prepare("UPDATE mobile_dashboards SET config = '{oops' WHERE id = ?").run(d.id);
  const got = getMobile(t.db, d.id);
  assert.deepEqual([got.tabs.length, allCards(got).length], [1, 0]);
  t.cleanup();
});

test("a row saved before tabs opens as one tab named after the dashboard, and keeps its cards on the next save", () => {
  const t = tempDb();
  const d = make(t.db, { name: "Rooms" });
  const legacy = JSON.stringify({ cards: [{ id: "a1", kind: "lights", size: 2, entities: ["light.a"] }, { id: "b2", kind: "rooms", size: 2 }], accent: "cyan", density: "compact", view: "both" });
  t.db.prepare("UPDATE mobile_dashboards SET config = ? WHERE id = ?").run(legacy, d.id);
  const old = getMobile(t.db, d.id);
  assert.deepEqual([old.tabs.length, old.tabs[0].name, old.tabs[0].cards.map((c) => c.id), old.accent, old.density, old.layout, old.motion], [1, "Rooms", ["a1", "b2"], "cyan", "compact", "tabs", "full"]);
  assert.deepEqual(listMobile(t.db)[0].cards, 2);
  const r = save(t.db, d.id, old.rev, { name: "Rooms 2" });
  assert.ok(r.ok);
  const stored = JSON.parse(String(t.db.prepare("SELECT config FROM mobile_dashboards WHERE id = ?").get(d.id)?.config));
  assert.equal(stored.cards, undefined);
  assert.deepEqual(stored.tabs[0].cards.map((c: { id: string }) => c.id), ["a1", "b2"]);
  assert.deepEqual(cleanMobileDashboard(r.ok ? r.dashboard : null).tabs, getMobile(t.db, d.id).tabs);
  t.cleanup();
});

test("a dashboard can not embed itself", () => {
  const t = tempDb();
  const a = make(t.db, { name: "A" });
  const b = make(t.db, { name: "B" });
  const embed = (dashboard: number) => [{ id: "m", name: "M", icon: "house", cards: [{ id: "e", kind: "embed", size: 4, options: { dashboard } }] }];
  const own = save(t.db, a.id, 1, { tabs: embed(a.id) });
  assert.ok(own.ok && own.dashboard.tabs[0].cards[0].options === undefined);
  const other = save(t.db, a.id, 2, { tabs: embed(b.id) });
  assert.ok(other.ok && other.dashboard.tabs[0].cards[0].options?.dashboard === b.id);
  t.cleanup();
});

test("the site index lists names and icons only", () => {
  const t = tempDb();
  const d = make(t.db, { name: "Phone", template: "overview" });
  const idx = siteIndex(t.db, "1.2.3");
  assert.deepEqual(idx, { app: "doshy", version: "1.2.3", mobile: [{ id: d.id, name: "Phone", icon: "house" }], plans: [{ id: 1, name: "Home", icon: "house" }], defaultPlanId: 1 });
  t.cleanup();
});
