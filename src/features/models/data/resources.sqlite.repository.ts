import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { inject, injectable } from 'inversify';
import { HttpError } from '@/core/services/http/http.errors';
import { all, one, run, tx, type Row } from '@/core/services/db/sql.utils';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import type {
  NewResource,
  PutResource,
  ResourceInfo,
  ResourceTotals,
  StoredResource,
} from '@/features/models/domain/resource.model';
import { MAX_TOTAL_BYTES } from '@/features/models/domain/resources.constants';
import type { IResourcesRepository } from '@/features/models/domain/resources.repository.interface';
import { checkNewResource } from '@/features/models/domain/resources.utils';

const select = (withData: boolean) =>
  `SELECT r.id, r.kind, r.name, r.mime, r.hash, r.meta, r.created_at, b.size${withData ? ', b.data' : ''} FROM resources r JOIN blobs b ON b.hash = r.hash`;

const asInfo = (r: Row): ResourceInfo => ({
  id: String(r.id),
  kind: String(r.kind),
  name: String(r.name),
  mime: String(r.mime),
  size: Number(r.size),
  hash: String(r.hash),
  meta: JSON.parse(String(r.meta)),
  createdAt: Number(r.created_at),
});

const bytesOf = (r: Row): Uint8Array => {
  if (!(r.data instanceof Uint8Array)) throw new Error('resource row without data');
  return r.data;
};

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

/** Drop a file's contents once no resource uses them any more. */
function dropIfOrphan(db: DatabaseSync, hash: string) {
  run(
    db,
    'DELETE FROM blobs WHERE hash = ? AND NOT EXISTS (SELECT 1 FROM resources WHERE hash = ?)',
    hash,
    hash,
  );
}

/** Total bytes of distinct stored contents. */
const storedBytes = (db: DatabaseSync): number =>
  Number(one(db, 'SELECT COALESCE(SUM(size), 0) AS n FROM blobs')?.n ?? 0);

// The functions below work on an open connection. The repository wraps them for a scope; they stay exported for the legacy code that
// already holds a connection (guest handlers, the Data panel numbers, backup) until it migrates.

/**
 * Store (or replace) a resource. The same contents under several ids are stored once (`deduped`). Refused with a plain-language error when
 * the id, type, size or the total allowance is wrong; nothing is written then.
 */
export function putResource(
  db: DatabaseSync,
  r: NewResource,
  now = Date.now(),
  totalLimit = MAX_TOTAL_BYTES,
): PutResource {
  const { mime, name, meta } = checkNewResource(r);
  const size = r.data.byteLength;
  const hash = sha256(r.data);

  return tx(db, () => {
    const before = one(db, 'SELECT hash, created_at FROM resources WHERE id = ?', r.id);
    const known = !!one(db, 'SELECT 1 AS x FROM blobs WHERE hash = ?', hash);
    if (!known) {
      if (storedBytes(db) + size > totalLimit)
        throw new HttpError(413, 'full', 'There is no room left to keep more files. Delete some in Data and backups first.');
      run(db, 'INSERT INTO blobs (hash, size, data) VALUES (?, ?, ?)', hash, size, r.data);
    }
    run(
      db,
      'INSERT INTO resources (id, kind, name, mime, hash, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, name = excluded.name, mime = excluded.mime, hash = excluded.hash, meta = excluded.meta',
      r.id,
      r.kind,
      name,
      mime,
      hash,
      meta,
      now,
    );
    if (before && String(before.hash) !== hash) dropIfOrphan(db, String(before.hash));
    return {
      id: r.id,
      kind: r.kind,
      name,
      mime,
      size,
      hash,
      meta: JSON.parse(meta),
      createdAt: before ? Number(before.created_at) : now,
      deduped: known && String(before?.hash) !== hash,
    };
  });
}

/** Metadata only (newest first), optionally one kind. With `inline`, only JSON resources (custom pieces) are listed, each carrying its parsed contents. */
export function listResources(
  db: DatabaseSync,
  opts: { kind?: string; inline?: boolean } = {},
): (ResourceInfo & { json?: unknown })[] {
  const where = [opts.kind ? 'r.kind = ?' : '', opts.inline ? "r.mime = 'application/json'" : '']
    .filter(Boolean)
    .join(' AND ');
  const sql = `${select(!!opts.inline)}${where ? ` WHERE ${where}` : ''} ORDER BY r.created_at DESC, r.id`;
  return (opts.kind ? all(db, sql, opts.kind) : all(db, sql)).map((r) => {
    const info = asInfo(r);
    return opts.inline && info.mime === 'application/json'
      ? { ...info, json: JSON.parse(Buffer.from(bytesOf(r)).toString('utf8')) }
      : info;
  });
}

export function getResource(db: DatabaseSync, id: string): StoredResource | null {
  const r = one(db, `${select(true)} WHERE r.id = ?`, id);
  return r ? { info: asInfo(r), data: bytesOf(r) } : null;
}

/** A resource's details without reading its contents (the file can be megabytes: a revalidating browser only needs the hash). */
export function getResourceInfo(db: DatabaseSync, id: string): ResourceInfo | null {
  const r = one(db, `${select(false)} WHERE r.id = ?`, id);
  return r ? asInfo(r) : null;
}

export function deleteResource(db: DatabaseSync, id: string): boolean {
  return tx(db, () => {
    const r = one(db, 'SELECT hash FROM resources WHERE id = ?', id);
    if (!r) return false;
    run(db, 'DELETE FROM resources WHERE id = ?', id);
    dropIfOrphan(db, String(r.hash));
    return true;
  });
}

export function resourceTotals(db: DatabaseSync): ResourceTotals {
  return {
    count: Number(one(db, 'SELECT COUNT(*) AS n FROM resources')?.n ?? 0),
    bytes: storedBytes(db),
    limit: MAX_TOTAL_BYTES,
  };
}

@injectable()
export class ResourcesSqliteRepository implements IResourcesRepository {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  put(scope: DbScope, r: NewResource, now?: number, totalLimit?: number): PutResource {
    return putResource(this.database.open(scope), r, now, totalLimit);
  }

  list(scope: DbScope, opts?: { kind?: string; inline?: boolean }) {
    return listResources(this.database.open(scope), opts);
  }

  get(scope: DbScope, id: string): StoredResource | null {
    return getResource(this.database.open(scope), id);
  }

  info(scope: DbScope, id: string): ResourceInfo | null {
    return getResourceInfo(this.database.open(scope), id);
  }

  remove(scope: DbScope, id: string): boolean {
    return deleteResource(this.database.open(scope), id);
  }

  totals(scope: DbScope): ResourceTotals {
    return resourceTotals(this.database.open(scope));
  }
}
