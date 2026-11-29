import type { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { AdvisorSettingsSqliteRepository } from '@/features/advisor/data/advisor-settings.sqlite.repository';
import { DEFAULT_SETTINGS } from '@/features/advisor/domain/advisor-settings.utils';
import { parseSettingsSave } from '@/features/advisor/domain/advisor-settings-save.utils';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';

const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((c) => c()));

function open() {
  const temp = tempDb();
  cleanups.push(temp.cleanup);
  return { ...temp, repo: new AdvisorSettingsSqliteRepository(new FakeDatabaseService(temp.db)) };
}
const save = (body: unknown) => parseSettingsSave(body);
const rows = (db: DatabaseSync, sql: string) => db.prepare(sql).all().map((r) => JSON.stringify(r)).join('\n');

describe('AdvisorSettingsSqliteRepository', () => {
  it('reads the defaults and no token from an empty database', () => {
    const { repo } = open();
    expect(repo.read(SHARED_SCOPE)).toEqual({ settings: DEFAULT_SETTINGS, tokenSaved: false });
    expect(repo.token(SHARED_SCOPE)).toBeNull();
  });

  it('saves validated settings and reads them back, with the token sealed outside the settings row', () => {
    const { repo, db } = open();
    const saved = repo.save(SHARED_SCOPE, save({ settings: { currency: 'USD', climate: { min: -999, max: 999 } }, token: 'test-token-12345678' }));
    expect(saved.tokenSaved).toBe(true);
    expect(saved.settings.currency).toBe('USD');
    expect(repo.read(SHARED_SCOPE)).toEqual(saved);
    expect(repo.token(SHARED_SCOPE)).toBe('test-token-12345678');
    expect(JSON.stringify(saved)).not.toContain('test-token');
    expect(rows(db, "SELECT value FROM settings WHERE key = 'housey-advisor'")).not.toContain('test-token');
    expect(rows(db, "SELECT value FROM meta WHERE key = 'advisor-entsoe-token'")).not.toContain('test-token');
    expect(rows(db, "SELECT value FROM meta WHERE key = 'advisor-entsoe-token'")).toContain('v1.');
  });

  it('keeps the token when only the settings change, replaces it with a new one and removes it on clearToken', () => {
    const { repo } = open();
    repo.save(SHARED_SCOPE, save({ settings: {}, token: 'first-token-1234' }));
    repo.save(SHARED_SCOPE, save({ settings: { currency: 'GBP' } }));
    expect(repo.token(SHARED_SCOPE)).toBe('first-token-1234');
    repo.save(SHARED_SCOPE, save({ settings: {}, token: 'second-token-1234' }));
    expect(repo.token(SHARED_SCOPE)).toBe('second-token-1234');
    expect(repo.save(SHARED_SCOPE, save({ settings: {}, clearToken: true })).tokenSaved).toBe(false);
    expect(repo.token(SHARED_SCOPE)).toBeNull();
  });

  it('keeps the key in a file beside the database', () => {
    const { repo, dir } = open();
    repo.save(SHARED_SCOPE, save({ settings: {}, token: 'test-token-12345678' }));
    expect(readFileSync(join(dir, 'doshy.key'), 'utf8').trim()).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rolls back the settings when the token cannot be written', () => {
    const { repo, db } = open();
    repo.save(SHARED_SCOPE, save({ settings: { currency: 'GBP' } }));
    db.exec("CREATE TRIGGER refuse_meta BEFORE INSERT ON meta BEGIN SELECT RAISE(ABORT, 'refused'); END");
    expect(() => repo.save(SHARED_SCOPE, save({ settings: { currency: 'USD' }, token: 'test-token-12345678' }))).toThrow();
    expect(db.isTransaction).toBe(false);
    expect(repo.read(SHARED_SCOPE).settings.currency).toBe('GBP');
  });
});
