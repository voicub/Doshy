import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createDashboard } from '@/features/plans/data/dashboards.datasource';
import { PlansDbInfoAdapter } from '@/features/plans/data/plans-db-info.adapter';
import { putPlan, saveVersion } from '@/features/plans/data/plans.datasource';
import { parseCreateBody } from '@/features/plans/domain/dashboard-input.utils';
import { planJson, tempDb } from '@test/core/services/db/test-db.harness';

test('plans add the home plan, version counts and per plan sizes, and the newest plan change', () => {
  const t = tempDb();
  const adapter = new PlansDbInfoAdapter();
  assert.equal(adapter.contribute(t.db).info.plan, null);
  const b = createDashboard(t.db, parseCreateBody({ name: 'Beta' }), 1500);
  putPlan(t.db, 1, { json: planJson('a'), baseRev: 0, format: 1 }, 1000);
  putPlan(t.db, b.id, { json: planJson('bb'), baseRev: 0, format: 1 }, 2000);
  saveVersion(t.db, b.id, 'x', 3000);
  const { info, changedAt } = adapter.contribute(t.db);
  assert.deepEqual(info.dashboards.map((d) => [d.id, d.name, d.versions]), [[1, 'Home', 0], [b.id, 'Beta', 1]]);
  assert.equal(info.versions, 1);
  assert.equal(info.plan?.rev, 1);
  assert.ok(changedAt !== null && changedAt >= 2000);
  t.cleanup();
});
