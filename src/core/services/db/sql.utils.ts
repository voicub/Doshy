import type { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite';

// One prepared statement per distinct SQL text and connection: the statements here are tiny and hot, so they are compiled once. The texts are fixed in the code
// (ids go in as parameters), so the cap is never reached; it only keeps a future query built from data from growing the map for ever (the oldest statement goes first).
const MAX_STATEMENTS = 256;
const cache = new WeakMap<DatabaseSync, Map<string, StatementSync>>();

function stmt(db: DatabaseSync, sql: string): StatementSync {
  let m = cache.get(db);
  if (!m) cache.set(db, (m = new Map()));
  let s = m.get(sql);
  if (!s) {
    if (m.size >= MAX_STATEMENTS) m.delete(m.keys().next().value as string);
    m.set(sql, (s = db.prepare(sql)));
  }
  return s;
}

export type Row = Record<string, unknown>;
export const one = (db: DatabaseSync, sql: string, ...args: SQLInputValue[]): Row | undefined =>
  stmt(db, sql).get(...args);
export const all = (db: DatabaseSync, sql: string, ...args: SQLInputValue[]): Row[] =>
  stmt(db, sql).all(...args);
export const run = (db: DatabaseSync, sql: string, ...args: SQLInputValue[]) =>
  stmt(db, sql).run(...args);

let savepoints = 0;

/**
 * Run `fn` in a write transaction that takes the write lock up front, so two writers queue (busy_timeout) instead of failing half way.
 * Called inside a transaction it becomes a savepoint: it still undoes its own writes when `fn` throws, and the outer transaction decides the rest
 * (a bundle import wraps many repository calls, each with its own `tx`, in one all or nothing transaction).
 */
export function tx<T>(db: DatabaseSync, fn: () => T): T {
  if (db.isTransaction) {
    const name = `sp${++savepoints}`;
    db.exec(`SAVEPOINT ${name}`);
    try {
      const out = fn();
      db.exec(`RELEASE ${name}`);
      return out;
    } catch (e) {
      if (db.isTransaction) db.exec(`ROLLBACK TO ${name}; RELEASE ${name}`);
      throw e;
    }
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw e;
  }
}
