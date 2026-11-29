import { afterEach, describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { SettingsService } from '@/core/services/db/settings.service';
import { CurtainAutomationSqliteRepository } from '@/features/appliances/data/curtain-automation.sqlite.repository';
import { CURTAIN_AUTOMATION_KEY, MAX_WHY } from '@/features/appliances/domain/curtain-automation.constants';
import type { CurtainAutoStore } from '@/features/appliances/domain/curtain-automation.model';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';

const closed = (why: string) => ({ memory: { dawnDay: '2026-06-10' }, last: { at: 7, action: 'close' as const, why } });

describe('CurtainAutomationSqliteRepository', () => {
  const opened: { cleanup: () => void }[] = [];
  afterEach(() => opened.splice(0).forEach((t) => t.cleanup()));
  function open() {
    const temp = tempDb();
    opened.push(temp);
    return { ...temp, repo: new CurtainAutomationSqliteRepository(new FakeDatabaseService(temp.db), new SettingsService()) };
  }

  it('starts empty', () => {
    expect(open().repo.load(SHARED_SCOPE)).toEqual({ items: {} });
  });

  it('keeps what is saved, for the curtains asked to keep, with short texts', () => {
    const { repo } = open();
    const store: CurtainAutoStore = { items: { a: closed('x'.repeat(400)), gone: closed('old') } };
    repo.save(SHARED_SCOPE, store, ['a']);
    const back = repo.load(SHARED_SCOPE);
    expect(Object.keys(back.items)).toEqual(['a']);
    expect(back.items.a.last?.why).toHaveLength(MAX_WHY);
    expect(back.items.a.memory).toEqual({ dawnDay: '2026-06-10' });
  });

  it('writes under the settings key the rule has always used', () => {
    const { repo, db } = open();
    repo.save(SHARED_SCOPE, { items: { a: closed('Closed') } }, ['a']);
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(CURTAIN_AUTOMATION_KEY) as { value: string };
    expect(JSON.parse(row.value).items.a.last.why).toBe('Closed');
  });

  it('reads a damaged row as empty, so the rule starts fresh and never acts by itself', () => {
    const { repo, db } = open();
    repo.save(SHARED_SCOPE, { items: { a: closed('Closed') } }, ['a']);
    db.prepare('UPDATE settings SET value = ? WHERE key = ?').run('garbage', CURTAIN_AUTOMATION_KEY);
    expect(repo.load(SHARED_SCOPE)).toEqual({ items: {} });
  });

  it('reads as empty when the table cannot be read', () => {
    const { repo, db } = open();
    db.exec('DROP TABLE settings');
    expect(repo.load(SHARED_SCOPE)).toEqual({ items: {} });
  });

  it('refuses to save when the database cannot be written', () => {
    const { repo, db } = open();
    db.exec("CREATE TRIGGER nowrite BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'read only'); END");
    expect(() => repo.save(SHARED_SCOPE, { items: { a: closed('x') } }, ['a'])).toThrow(/read only/);
  });
});
