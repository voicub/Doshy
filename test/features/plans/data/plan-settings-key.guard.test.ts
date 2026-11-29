import assert from "node:assert/strict";
import { test } from "vitest";
import { createDashboard, softDeleteDashboard } from "@/features/plans/data/dashboards.datasource";
import { PlanSettingsKeyGuard } from "@/features/plans/data/plan-settings-key.guard";
import { parseCreateBody } from "@/features/plans/domain/dashboard-input.utils";
import { HttpError } from "@/core/services/http/http.errors";
import { tempDb } from "@test/core/services/db/test-db.harness";
import { settingsHelpers } from "@test/support/settings.harness";

const { getSettings, setSettings } = settingsHelpers([new PlanSettingsKeyGuard()]);
const refused = (status: number) => (e: unknown) => e instanceof HttpError && e.status === status;

test("a plan's settings are kept under housey-plan.<id>, only for a plan that exists, and the old bare key is refused", () => {
  const t = tempDb();
  const b = createDashboard(t.db, parseCreateBody({ name: "Beta" })).id;
  assert.equal(setSettings(t.db, { "housey-plan.1": { v: 1 }, [`housey-plan.${b}`]: { v: 2 } }), 2);
  assert.throws(() => setSettings(t.db, { "housey-plan": { v: 1 } }), refused(400), "what a tab opened before multi-plan would send");
  for (const key of ["housey-plan.", "housey-plan.x", "housey-plan.1.2", "housey-plan.01x", "housey-plan.007", "housey-plan.-1"]) assert.throws(() => setSettings(t.db, { [key]: 1 }), refused(400), key);
  assert.throws(() => setSettings(t.db, { "housey-plan.99": 1 }), refused(404), "no row for a plan that never existed");
  softDeleteDashboard(t.db, b, 1000);
  assert.throws(() => setSettings(t.db, { [`housey-plan.${b}`]: { v: 3 }, other: 1 }), refused(404), "nor for a deleted one, and the rest of that write is not applied");
  assert.equal(getSettings(t.db).other, undefined);
  assert.equal(setSettings(t.db, { "housey-planner": 1, "housey-plan-x": 2 }), 2, "other keys that merely start alike are ordinary");
  t.cleanup();
});
