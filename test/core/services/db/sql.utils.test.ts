import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { all, one, run, tx } from '@/core/services/db/sql.utils';
import { tempDb } from './test-db.harness';

/** A throwaway database with one table, removed afterwards. */
function withTable(fn: (db: DatabaseSync, rows: () => number[]) => void) {
  const t = tempDb();
  try {
    t.db.exec('CREATE TABLE t (n INTEGER)');
    fn(t.db, () => all(t.db, 'SELECT n FROM t ORDER BY n').map((r) => Number(r.n)));
  } finally {
    t.cleanup();
  }
}

describe('tx', () => {
  it('commits on success and rolls back on a throw', () =>
    withTable((db, rows) => {
      tx(db, () => run(db, 'INSERT INTO t VALUES (1)'));
      expect(() =>
        tx(db, () => {
          run(db, 'INSERT INTO t VALUES (2)');
          throw new Error('no');
        }),
      ).toThrow('no');
      expect(rows()).toEqual([1]);
      expect(db.isTransaction).toBe(false);
    }));

  it('nests as a savepoint: an inner failure undoes only the inner writes, an outer failure undoes both', () =>
    withTable((db, rows) => {
      tx(db, () => {
        run(db, 'INSERT INTO t VALUES (1)');
        expect(() =>
          tx(db, () => {
            run(db, 'INSERT INTO t VALUES (2)');
            throw new Error('inner');
          }),
        ).toThrow('inner');
        tx(db, () => run(db, 'INSERT INTO t VALUES (3)'));
      });
      expect(rows()).toEqual([1, 3]);

      expect(() =>
        tx(db, () => {
          tx(db, () => run(db, 'INSERT INTO t VALUES (4)'));
          throw new Error('outer');
        }),
      ).toThrow('outer');
      expect(rows()).toEqual([1, 3]);
      expect(db.isTransaction).toBe(false);
    }));
});

describe('the statement cache', () => {
  it('prepares a text once, and never keeps more than a few hundred', () => {
    const prepared: string[] = [];
    const db = {
      prepare: (sql: string) => (prepared.push(sql), { get: () => undefined }),
    } as unknown as DatabaseSync;
    one(db, 'SELECT 1');
    one(db, 'SELECT 1');
    expect(prepared).toEqual(['SELECT 1']);
    for (let i = 0; i < 300; i++) one(db, `SELECT ${i + 2}`);
    prepared.length = 0;
    one(db, 'SELECT 1'); // the oldest was let go: it is prepared again
    one(db, 'SELECT 300'); // a recent one is still kept
    expect(prepared).toEqual(['SELECT 1']);
  });
});
