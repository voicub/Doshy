import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'vitest';
import { putPlan } from '@/features/plans/data/plans.datasource';
import { tempDb } from '@test/core/services/db/test-db.harness';
import { installBrowser } from './plan-sync.harness';

// The 3D card of a Lovelace dashboard (?embed=1) keeps its copy in sessionStorage and only reads. The custom pieces store loads with the 3D scene, after the
// plan store has started the first reconcile: it must still get its pieces from the server, or every imported model reads "Missing" (docs/backup.md).
const t = tempDb();
putPlan(t.db, 1, {
  json: JSON.stringify({ walls: [], openings: [], rooms: [], items: [] }),
  baseRev: 0,
  format: 15,
});
const chair = { kind: 'my_chair', name: 'Chair', model: { id: 'm_chair', ext: 'glb', bytes: 44 } };
const h = installBrowser(t.db, { search: '?embed=1', pieces: [chair] });
const { PlanSyncService } = await import('@/features/plans/application/plan-sync.service');
const { PlansHttpRepository } = await import('@/features/plans/data/plans.http.repository');
const sync = new PlanSyncService(new PlansHttpRepository(), () => undefined);

test('an embedded page reads pieces for a store that registers after the first reconcile, and sends nothing', async () => {
  const plan = sync.storage('housey-plan', 'plan', 15);
  plan.bind(() => undefined);
  await sleep(100); // the first reconcile has run: the pieces store is late, like the real one

  let rehydrated = 0;
  const pieces = sync.storage('housey-custom', 'pieces', 1);
  pieces.bind(() => void rehydrated++);
  for (let i = 0; i < 300 && !rehydrated; i++) await sleep(10);

  assert.equal(rehydrated, 1, 'the store was told to read again');
  const stored = JSON.parse(h.session.get('housey-custom') ?? 'null');
  assert.deepEqual(stored.state.pieces, [chair]);
  assert.equal(h.ls.has('housey-custom'), false, "never in the owner's localStorage copy");
  assert.deepEqual(
    h.requests.filter((r) => !r.startsWith('GET')),
    [],
    'a read only view sends nothing',
  );
});
