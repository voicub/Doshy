import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { createHome, parseNewHome } from '@/core/services/home-assistant/ha-connections.utils';
import { GuestSharedPlanSqliteRepository } from '@/features/guests/data/guest-shared-plan.sqlite.repository';
import { patchDashboard } from '@/features/plans/data/dashboards.datasource';
import { planSettingsKey } from '@/features/plans/domain/plan-identity.utils';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';

const scope = SHARED_SCOPE;
type TempDb = { db: DatabaseSync; cleanup: () => void };

describe('GuestSharedPlanSqliteRepository', () => {
  let t: TempDb;
  let repo: GuestSharedPlanSqliteRepository;
  const saveSettings = (value: string) =>
    t.db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, 1)').run(planSettingsKey(1), value);

  beforeEach(() => {
    t = tempDb();
    repo = new GuestSharedPlanSqliteRepository(new FakeDatabaseService(t.db));
  });
  afterEach(() => t.cleanup());

  describe('alive', () => {
    it('is true for a plan that is there and false for a deleted or unknown one', () => {
      expect(repo.alive(scope, 1)).toBe(true);
      expect(repo.alive(scope, 99)).toBe(false);
      t.db.prepare('UPDATE dashboards SET deleted_at = 1 WHERE id = 1').run();
      expect(repo.alive(scope, 1)).toBe(false);
    });
  });

  describe('look', () => {
    it('is a studio with the walls cut away when the owner saved nothing', () => {
      expect(repo.look(scope, 1)).toEqual({ environment: 'studio', cutaway: true });
    });

    it('reads the two view settings the owner saved beside the plan', () => {
      saveSettings(JSON.stringify({ state: { environment: 'garden', cutaway: false }, version: 3 }));

      expect(repo.look(scope, 1)).toEqual({ environment: 'garden', cutaway: false });
    });

    it('falls back to the defaults for a setting that cannot be read or holds something else', () => {
      saveSettings('{not json');
      expect(repo.look(scope, 1)).toEqual({ environment: 'studio', cutaway: true });

      saveSettings(JSON.stringify({ state: { environment: 'moon', cutaway: 'no' } }));
      expect(repo.look(scope, 1)).toEqual({ environment: 'studio', cutaway: true });
    });
  });

  describe('homeOf', () => {
    it('is the main home until the plan is linked to another one', () => {
      expect(repo.homeOf(scope, 1)).toBeNull();
      const home = createHome(t.db, parseNewHome({ name: 'Holiday house', url: 'http://127.0.0.1:9', token: 'tok-aaaa-1111' }));
      patchDashboard(t.db, 1, { haConnection: home.id });

      expect(repo.homeOf(scope, 1)).toBe(home.id);
    });
  });
});
