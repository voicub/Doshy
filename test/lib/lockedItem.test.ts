import { test } from 'vitest';
import assert from "node:assert/strict";
import { commitPlan, undoStep, redoStep, type HistoryState } from "@/features/plans/domain/plan-history.utils";
import { checkPlan } from "@/features/plans/domain/plan-doc.utils";
import { getPlan, putPlan } from "@/features/plans/data/plans.datasource";
import { tempDb } from "@test/core/services/db/test-db.harness";
import type { Item, Plan } from "@/features/plans/domain/plan.model";

const item = (extra: Partial<Item> = {}): Item => ({ id: "rug", kind: "rug", x: 1, y: 2, rot: 0, w: 2, d: 1.4, h: 0.02, ...extra });
const plan = (items: Item[]): Plan => ({ walls: [], openings: [], rooms: [], items });
/** What the store's `patch("item", id, p)` does to the list. */
const patched = (p: Plan, id: string, change: Partial<Item>): Plan => ({ ...p, items: p.items.map((o) => (o.id === id ? { ...o, ...change } : o)) });
const apply = (s: HistoryState, r: Partial<HistoryState>): HistoryState => ({ ...s, ...r });

test("locking is one undo step and undo/redo restore the flag", () => {
  let s: HistoryState = { plan: plan([item()]), past: [], future: [], gesture: false };
  s = apply(s, commitPlan(s, patched(s.plan, "rug", { locked: true })));
  assert.equal(s.plan.items[0].locked, true);
  assert.equal(s.past.length, 1);
  s = apply(s, commitPlan(s, patched(s.plan, "rug", { locked: undefined })));
  assert.equal(s.plan.items[0].locked, undefined);
  s = apply(s, undoStep(s));
  assert.equal(s.plan.items[0].locked, true);
  s = apply(s, undoStep(s));
  assert.equal(s.plan.items[0].locked, undefined);
  s = apply(s, redoStep(s));
  assert.equal(s.plan.items[0].locked, true);
});

test("a locked item survives the server round trip, unlocked items carry no flag", () => {
  const p = plan([item({ locked: true }), item({ id: "sofa", kind: "sofa" })]);
  const t = tempDb();
  try {
    const { json } = checkPlan(p);
    putPlan(t.db, 1, { json, baseRev: 0, format: 3 });
    const got = JSON.parse(getPlan(t.db, 1)!.json) as Plan;
    assert.deepEqual(got.items.map((i) => i.locked), [true, undefined]);
  } finally {
    t.cleanup();
  }
});
