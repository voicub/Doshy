import assert from 'node:assert/strict';
import { test } from 'vitest';
import { ResourcesDbInfoAdapter } from '@/features/models/data/resources-db-info.adapter';
import { MAX_TOTAL_BYTES } from '@/features/models/domain/resources.constants';
import { tempDb } from '@test/core/services/db/test-db.harness';

test('resources add their totals to the Data panel and never move the save time', () => {
  const t = tempDb();
  const out = new ResourcesDbInfoAdapter().contribute(t.db);
  assert.deepEqual(out, { info: { resources: { count: 0, bytes: 0, limit: MAX_TOTAL_BYTES } }, changedAt: null });
  t.cleanup();
});
