import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_MOBILE } from "../mobile.ts";
import { createDashboard, parseCreateBody, softDeleteDashboard } from "./dashboards.ts";
import { HttpError } from "./errors.ts";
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
} from "./mobile.ts";
import { putPlan } from "./plans.ts";
import { tempDb } from "./testDb.ts";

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
  assert.ok(a.cards.length > 3 && a.cards.every((c) => c.id));
  assert.deepEqual(listMobile(t.db).map((d) => [d.id, d.cards]), [[a.id, a.cards.length], [b.id, b.cards.length]]);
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
  assert.deepEqual(d.cards[0].roomIds, ["k"]);
  assert.equal(d.planId, p.id);
  softDeleteDashboard(t.db, p.id, 2000);
  assert.equal(getMobile(t.db, d.id).planId, null, "a deleted plan no longer counts as linked");
  t.cleanup();
});

test("saving needs the latest revision; a stale one gets the server's copy and writes nothing", () => {
  const t = tempDb();
  const d = make(t.db, { template: "blank" });
  const cards = [{ kind: "lights", entities: ["light.a"] }, { kind: "bogus" }];
  const r = save(t.db, d.id, 1, { name: "  Phone <i>  ", columns: 3, cards, accent: "pink", density: "compact", view: "both" });
  assert.ok(r.ok && r.changed && r.dashboard.rev === 2);
  assert.deepEqual([r.dashboard.name, r.dashboard.columns, r.dashboard.accent, r.dashboard.density, r.dashboard.view, r.dashboard.cards.map((c) => c.kind)], ["Phone i", 3, "pink", "compact", "both", ["lights"]]);
  const stale = save(t.db, d.id, 1, { name: "Mine" });
  assert.ok(!stale.ok && stale.server.rev === 2 && stale.server.name === "Phone i");
  assert.equal(getMobile(t.db, d.id).name, "Phone i");
  const same = save(t.db, d.id, 2, { name: "Phone i", columns: 3 }, 9999);
  assert.ok(same.ok && !same.changed && same.dashboard.rev === 2 && same.dashboard.updatedAt === 2000, "no change keeps the revision");
  t.cleanup();
});

test("bad save bodies are refused", () => {
  for (const bad of [null, {}, { baseRev: -1 }, { baseRev: "1" }, { baseRev: 1, columns: 9 }, { baseRev: 1, icon: "Bad Icon" }, { baseRev: 1, accent: "red" }, { baseRev: 1, view: "grid" }, { baseRev: 1, cards: "x" }, { baseRev: 1, name: "" }, { baseRev: 1, planId: 0 }, { baseRev: 1, haConnection: "x" }]) {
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
  assert.deepEqual([copy.name, copy.rev, copy.accent, copy.cards.length], ["Full copy", 1, "cyan", full.cards.length]);
  assert.equal(duplicateMobile(t.db, full.id).name, "Full copy 2");
  assert.equal(listMobile(t.db).at(-1)?.name, "Full copy 2");
  void b;
  while (listMobile(t.db).length < MAX_MOBILE) make(t.db);
  assert.throws(() => make(t.db), refused(409, "too_many"));
  assert.throws(() => duplicateMobile(t.db, a.id), refused(409, "too_many"));
  t.cleanup();
});

test("a damaged config still opens, empty", () => {
  const t = tempDb();
  const d = make(t.db, { template: "overview" });
  t.db.prepare("UPDATE mobile_dashboards SET config = '{oops' WHERE id = ?").run(d.id);
  assert.deepEqual(getMobile(t.db, d.id).cards, []);
  t.cleanup();
});

test("the site index lists names and icons only", () => {
  const t = tempDb();
  const d = make(t.db, { name: "Phone", template: "overview" });
  const idx = siteIndex(t.db, "1.2.3");
  assert.deepEqual(idx, { app: "doshy", version: "1.2.3", mobile: [{ id: d.id, name: "Phone", icon: "house" }], plans: [{ id: 1, name: "Home", icon: "house" }], defaultPlanId: 1 });
  t.cleanup();
});
