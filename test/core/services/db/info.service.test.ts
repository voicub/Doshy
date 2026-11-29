import assert from 'node:assert/strict';
import { test } from 'vitest';
import { DbInfoService } from '@/core/services/db/info.service';
import type { IDbInfoContributor } from '@/core/services/db/info.service.interface';
import { MIGRATIONS } from '@/core/services/db/migrations.registry';
import { settingsHelpers } from '@test/support/settings.harness';
import { tempDb } from './test-db.harness';

const contributor = (
  info: Record<string, unknown>,
  changedAt: number | null,
): IDbInfoContributor => ({
  contribute: () => ({ info, changedAt }),
});

test('the core numbers stand alone: settings count, schema, no save time without settings or contributors', () => {
  const t = tempDb();
  const info = new DbInfoService([]).info(t.db);
  assert.equal(info.settings, 0);
  assert.equal(info.schema, MIGRATIONS.length);
  assert.equal(info.lastSavedAt, null);
  assert.equal(typeof info.bytes, 'number');
  assert.equal(info.lastBackupAt === null || typeof info.lastBackupAt === 'number', true);
  assert.deepEqual(Object.keys(info).sort(), [
    'bytes',
    'lastBackupAt',
    'lastSavedAt',
    'schema',
    'settings',
  ]);
  t.cleanup();
});

test('contributors add their keys and lastSavedAt is the newest of settings and every contributor', () => {
  const t = tempDb();
  const { setSettings } = settingsHelpers();
  setSettings(t.db, { a: 1, b: 2 }, 5000);
  const make = (...c: IDbInfoContributor[]) => new DbInfoService(c).info(t.db);
  const info = make(contributor({ x: 1 }, 3000), contributor({ y: 2 }, null));
  assert.equal(info.x, 1);
  assert.equal(info.y, 2);
  assert.equal(info.settings, 2);
  assert.equal(info.lastSavedAt, 5000, 'settings are newer');
  assert.equal(make(contributor({}, 9000)).lastSavedAt, 9000, 'a contributor is newer');
  t.cleanup();
});

test('with no settings the newest contributor time is the save time', () => {
  const t = tempDb();
  assert.equal(
    new DbInfoService([contributor({}, 4000), contributor({}, 2000)]).info(t.db).lastSavedAt,
    4000,
  );
  t.cleanup();
});
