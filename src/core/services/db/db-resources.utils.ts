import { TRANSFER_TIMEOUT_MS } from '@/core/utils/request-timeout.utils';
import type { DbCoreInfo } from './info.service.interface';
import { ApiError, asJson, request } from './db-http.utils';

/** Typed calls to the generic tables of /api/db: resources (files and pieces kept by the server), the info panel and the backup. */

/** One resource as the server lists it. */
export type ResourceInfo = {
  id: string;
  kind: string;
  name: string;
  mime: string;
  size: number;
  hash: string;
  meta: unknown;
  createdAt: number;
};

export type ResourceList = {
  resources: (ResourceInfo & { json?: unknown })[];
  totals: { count: number; bytes: number; limit: number };
};

export const fetchInfo = <T extends DbCoreInfo = DbCoreInfo>() => asJson<T>('/api/db/info');

export const fetchResources = (kind?: string, inline = false) =>
  asJson<ResourceList>(
    `/api/db/resources?${new URLSearchParams({ ...(kind ? { kind } : {}), ...(inline ? { inline: '1' } : {}) })}`,
  );

export const putResource = (
  r: { id: string; kind: string; mime: string; name?: string; meta?: object },
  body: BodyInit,
  keepalive?: boolean,
) =>
  asJson<{ resource: ResourceInfo & { deduped: boolean } }>(
    `/api/db/resources?${new URLSearchParams({ id: r.id, kind: r.kind, ...(r.name ? { name: r.name } : {}), ...(r.meta ? { meta: JSON.stringify(r.meta) } : {}) })}`,
    { method: 'POST', headers: { 'content-type': r.mime }, body, keepalive },
    TRANSFER_TIMEOUT_MS,
  ).then((x) => x.resource);

/** Deleting something that is already gone counts as done. */
export const deleteResource = (id: string) =>
  request(`/api/db/resources/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(
    () => undefined,
    (e) => {
      if (!(e instanceof ApiError && e.status === 404)) throw e;
    },
  );

/** The file's bytes and type, or null when the server does not have it. Pass the hash from a list to get the long-cached URL. */
export async function fetchResourceFile(
  id: string,
  hash?: string,
): Promise<{ mime: string; buf: ArrayBuffer } | null> {
  try {
    const res = await request(
      `/api/db/resources/${encodeURIComponent(id)}${hash ? `?h=${hash}` : ''}`,
      { cache: 'default' },
      TRANSFER_TIMEOUT_MS,
    );
    return {
      mime: res.headers.get('content-type') ?? 'application/octet-stream',
      buf: await res.arrayBuffer(),
    };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const BACKUP_URL = '/api/db/backup';

/** Replace everything with a backup file. The server checks it first and keeps a safety copy of what it replaces. */
export const importBackup = <T extends DbCoreInfo = DbCoreInfo>(file: Blob) =>
  asJson<T>(
    BACKUP_URL,
    { method: 'POST', headers: { 'content-type': 'application/vnd.sqlite3' }, body: file },
    TRANSFER_TIMEOUT_MS,
  );
