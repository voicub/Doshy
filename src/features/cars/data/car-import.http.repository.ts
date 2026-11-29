import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import {
  REQUEST_TIMEOUT_MS,
  TRANSFER_TIMEOUT_MS,
  within,
} from '@/core/utils/request-timeout.utils';
import { FinderError } from '@/features/cars/domain/car-import.errors';
import type { ICarImportClient } from '@/features/cars/domain/car-import.http.repository.interface';
import type { AutoDownload, ModelDownload } from '@/features/cars/domain/car-import.model';
import type {
  ApiError,
  ImportReport,
  ModelAttribution,
  SearchPage,
} from '@/features/models/domain/model-library.model';

/** Plain-language failure for a response that is not our JSON error (server down, offline). */
const OFFLINE = new FinderError(
  'offline',
  'Could not reach the app server. Check that it is running and that this computer is online.',
);

async function asError(res: Response): Promise<FinderError> {
  const body = (await res.json().catch(() => null)) as ApiError | null;
  const e = body?.error;
  return e
    ? new FinderError(e.code, e.message, e.steps)
    : new FinderError('upstream', 'The model library did not answer. Try again in a minute.');
}

const decodeMeta = <T>(header: string | null): T => {
  if (!header)
    throw new FinderError('upstream', 'The download came without its credits, so it was not kept.');
  const bytes = Uint8Array.from(atob(header), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
};

async function post(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: within(TRANSFER_TIMEOUT_MS, signal),
  }).catch((e) => {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    throw OFFLINE;
  });
  if (!res.ok) throw await asError(res);
  return res;
}

type DownloadMeta = { attribution: ModelAttribution; report: ImportReport };
type AutoMeta = Omit<AutoDownload, 'buf'>;

/** The model library routes of our own server (/api/models/*), which hold the Sketchfab token. */
@injectable()
export class CarImportHttpRepository implements ICarImportClient {
  async search(
    q: string,
    opts: { cursor?: string | null; heavy: boolean },
    signal?: AbortSignal,
  ): Promise<SearchPage> {
    const p = new URLSearchParams({ q });
    if (opts.cursor) p.set('cursor', opts.cursor);
    if (opts.heavy) p.set('heavy', '1');
    const res = await fetch(`/api/models/search?${p}`, {
      signal: within(REQUEST_TIMEOUT_MS, signal),
    }).catch((e) => {
      if (e instanceof Error && e.name === 'AbortError') throw e;
      throw OFFLINE;
    });
    if (!res.ok) throw await asError(res);
    return (await res.json()) as SearchPage;
  }

  async download(uid: string, signal?: AbortSignal): Promise<ModelDownload> {
    const res = await post('/api/models/import', { uid }, signal);
    return {
      buf: await res.arrayBuffer(),
      ...decodeMeta<DownloadMeta>(res.headers.get('x-housey-model')),
    };
  }

  async autoDownload(carId: string, skip: string[], signal?: AbortSignal): Promise<AutoDownload> {
    const res = await post('/api/models/auto', { carId, skip: skip.slice(-20) }, signal);
    const meta = decodeMeta<AutoMeta>(res.headers.get('x-housey-model'));
    return { buf: await res.arrayBuffer(), ...meta };
  }

  async tokenStatus(): Promise<boolean> {
    const res = await fetch('/api/models/status', {
      cache: 'no-store',
      signal: within(REQUEST_TIMEOUT_MS),
    }).catch(() => null);
    if (!res?.ok) return false;
    const body: unknown = await res.json().catch(() => null);
    return isRecord(body) && body.tokenConfigured === true;
  }
}
