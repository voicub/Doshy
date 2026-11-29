import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { CalendarEventsSqliteRepository } from '@/features/calendar/data/calendar-events.sqlite.repository';
import { MAX_EVENTS } from '@/features/calendar/domain/calendar.constants';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';

const timed = (title: string, start: string, end: string, extra = {}) => ({ title, allDay: false, start, end, description: '', location: '', ...extra });
const day = (title: string, start: string, end: string) => ({ title, allDay: true, start, end, description: '', location: '' });
const ms = (iso: string) => Date.parse(iso);
const FOREVER = ms('2100-01-01T00:00:00Z');
const refused = (status: number) => expect.objectContaining({ status });

/** A database service that remembers the scopes it was asked to open. */
class ScopeSpyDatabase extends FakeDatabaseService {
  readonly scopes: (DbScope | undefined)[] = [];

  override open(scope?: DbScope): DatabaseSync {
    this.scopes.push(scope);
    return super.open();
  }
}

describe('CalendarEventsSqliteRepository', () => {
  const opened: { cleanup: () => void }[] = [];
  const open = () => {
    const t = tempDb();
    opened.push(t);
    const database = new ScopeSpyDatabase(t.db);
    return { ...t, database, repo: new CalendarEventsSqliteRepository(database), scope: SHARED_SCOPE };
  };
  afterEach(() => opened.splice(0).forEach((t) => t.cleanup()));

  it('starts empty: the events table is created by the migration', () => {
    const { repo, scope } = open();
    expect(repo.list(scope, 0, FOREVER)).toEqual([]);
  });

  it('stores an event and reads it back in Home Assistant\'s event shape', () => {
    const { repo, scope } = open();
    const made = repo.add(scope, timed('Dentist', '2026-11-21T14:00:00+02:00', '2026-11-21T15:00:00+02:00', { description: 'Bring card', location: 'Main St' }));
    expect(made.uid).toMatch(/^[0-9a-f-]{36}$/);
    const [got] = repo.list(scope, ms('2026-11-21T00:00:00Z'), ms('2026-11-22T00:00:00Z'));
    expect(got).toEqual({ uid: made.uid, summary: 'Dentist', start: { dateTime: '2026-11-21T14:00:00+02:00' }, end: { dateTime: '2026-11-21T15:00:00+02:00' }, description: 'Bring card', location: 'Main St' });
    const a = repo.add(scope, day('Holiday', '2026-12-24', '2026-12-27'));
    expect([a.start, a.end]).toEqual([{ date: '2026-12-24' }, { date: '2026-12-27' }]);
  });

  it('returns the events that touch a range: timed exactly, whole-day ones with a day of margin for the browser\'s zone', () => {
    const { repo, scope } = open();
    repo.add(scope, timed('before', '2026-11-20T10:00:00Z', '2026-11-20T11:00:00Z'));
    repo.add(scope, timed('inside', '2026-11-21T10:00:00Z', '2026-11-21T11:00:00Z'));
    repo.add(scope, timed('ends at start', '2026-11-20T23:00:00Z', '2026-11-21T00:00:00Z'));
    repo.add(scope, timed('overlaps start', '2026-11-20T23:00:00Z', '2026-11-21T01:00:00Z'));
    repo.add(scope, timed('starts at end', '2026-11-22T00:00:00Z', '2026-11-22T01:00:00Z'));
    repo.add(scope, day('whole day inside', '2026-11-21', '2026-11-22'));
    repo.add(scope, day('whole day long ago', '2026-11-01', '2026-11-05'));
    repo.add(scope, day('whole day edge', '2026-11-20', '2026-11-21'));
    const names = repo.list(scope, ms('2026-11-21T00:00:00Z'), ms('2026-11-22T00:00:00Z')).map((e) => e.summary).sort();
    expect(names).toEqual(['inside', 'overlaps start', 'whole day edge', 'whole day inside']);
  });

  it('refuses a bad event with a plain sentence and stores nothing', () => {
    const { repo, scope } = open();
    const bad: unknown[] = [
      null,
      {},
      timed('', '2026-11-21T14:00:00Z', '2026-11-21T15:00:00Z'),
      timed('x', '2026-11-21T15:00:00Z', '2026-11-21T14:00:00Z'),
      timed('x', '2026-11-21T14:00:00', '2026-11-21T15:00:00'),
      day('x', '2026-11-21', '2026-11-21'),
      timed('x'.repeat(201), '2026-11-21T14:00:00Z', '2026-11-21T15:00:00Z'),
    ];
    for (const b of bad) expect(() => repo.add(scope, b), JSON.stringify(b)).toThrow(refused(400));
    expect(repo.list(scope, 0, FOREVER)).toHaveLength(0);
  });

  it('removes one event; an unknown or odd id is a plain no', () => {
    const { repo, scope } = open();
    const a = repo.add(scope, timed('a', '2026-11-21T10:00:00Z', '2026-11-21T11:00:00Z'));
    const b = repo.add(scope, timed('b', '2026-11-21T12:00:00Z', '2026-11-21T13:00:00Z'));
    expect(repo.remove(scope, a.uid)).toBe(true);
    expect(repo.remove(scope, a.uid)).toBe(false);
    expect(repo.remove(scope, "x'; DROP TABLE events; --")).toBe(false);
    expect(repo.list(scope, 0, FOREVER).map((e) => e.uid)).toEqual([b.uid]);
  });

  it('keeps a ceiling on how many events are stored', () => {
    const { repo, scope, db } = open();
    db.exec('BEGIN');
    const insert = db.prepare("INSERT INTO events (id, title, all_day, start_at, end_at, start_ms, end_ms, created_at) VALUES (?, 't', 0, 's', 'e', 1, 2, 3)");
    for (let i = 0; i < MAX_EVENTS; i++) insert.run(`e${i}`);
    db.exec('COMMIT');
    expect(() => repo.add(scope, timed('one too many', '2026-11-21T10:00:00Z', '2026-11-21T11:00:00Z'))).toThrow(refused(413));
  });

  it('stamps the creation time with the clock it is given', () => {
    const { repo, scope, db } = open();
    const made = repo.add(scope, timed('a', '2026-11-21T10:00:00Z', '2026-11-21T11:00:00Z'), 1234);
    expect(db.prepare('SELECT created_at FROM events WHERE id = ?').get(made.uid)).toMatchObject({ created_at: 1234 });
  });

  it('works on the database of the scope it is given', () => {
    const { repo, database, scope } = open();
    repo.list(scope, 0, 1);
    repo.add(scope, timed('a', '2026-11-21T10:00:00Z', '2026-11-21T11:00:00Z'));
    repo.remove(scope, 'x');
    expect(database.scopes).toEqual([scope, scope, scope]);
  });
});
