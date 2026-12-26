import { injectable } from 'inversify';
import {
  REQUEST_TIMEOUT_MS,
  TRANSFER_TIMEOUT_MS,
  within,
} from '@/core/utils/request-timeout.utils';
import { ModelFinderError } from '@/features/models/domain/model-finder.errors';
import type {
  FinderDownload,
  FinderQuery,
  IModelFinderClient,
} from '@/features/models/domain/model-finder.model';
import { fileCreditParams } from '@/features/models/domain/model-file-credit.utils';
import { finderSearchParams } from '@/features/models/domain/model-finder-query.utils';
import type {
  ApiError,
  ImportReport,
  ModelAttribution,
} from '@/features/models/domain/model-library.model';
import type {
  DownloadRequest,
  FileCredit,
  ModelSearchPage,
  SourceStatus,
} from '@/features/models/domain/model-source.model';

/** Plain-language failure for a response that is not our JSON error (server down, offline). */
const OFFLINE = new ModelFinderError(
  'offline',
  'Could not reach the app server. Check that it is running and that this computer is online.',
);

async function asError(res: Response): Promise<ModelFinderError> {
  const body = (await res.json().catch(() => null)) as ApiError | { error?: string; code?: string } | null;
  const e = body?.error;
  if (typeof e === 'string') // the shared request guard (too big, wrong type, too many) replies a plain sentence
    return new ModelFinderError(res.status === 413 ? 'too_big' : res.status === 429 ? 'rate_limited' : 'bad_request', e);
  return e
    ? new ModelFinderError(e.code, e.message, e.steps)
    : new ModelFinderError('upstream', 'The model library did not answer. Try again in a minute.');
}

type DownloadMeta = { attribution: ModelAttribution; report: ImportReport };

function decodeMeta(header: string | null): DownloadMeta {
  if (!header)
    throw new ModelFinderError(
      'upstream',
      'The download came without its credits, so it was not kept.',
    );
  const bytes = Uint8Array.from(atob(header), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as DownloadMeta;
}

/** A fetch that turns a network failure into the plain "cannot reach the server" sentence and a refusal into its `ModelFinderError`; an abort passes through. */
async function call(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init).catch((e) => {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    throw OFFLINE;
  });
  if (!res.ok) throw await asError(res);
  return res;
}

type StatusReply = { tokenConfigured?: boolean; sources?: SourceStatus[] };

/** The home model finder's calls to the model library routes of our own server (/api/models/*), which hold the keys of the libraries. */
@injectable()
export class ModelFinderHttpRepository implements IModelFinderClient {
  async search(query: FinderQuery, signal?: AbortSignal): Promise<ModelSearchPage> {
    const res = await call(`/api/models/search?${finderSearchParams(query)}`, {
      signal: within(REQUEST_TIMEOUT_MS, signal),
    });
    return (await res.json()) as ModelSearchPage;
  }

  async download(request: DownloadRequest, signal?: AbortSignal): Promise<FinderDownload> {
    const res = await call('/api/models/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: within(TRANSFER_TIMEOUT_MS, signal),
    });
    return { buf: await res.arrayBuffer(), ...decodeMeta(res.headers.get('x-housey-model')) };
  }

  async upload(file: Blob, credit: FileCredit, signal?: AbortSignal): Promise<FinderDownload> {
    const res = await call(`/api/models/file?${fileCreditParams(credit)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
      signal: within(TRANSFER_TIMEOUT_MS, signal),
    });
    return { buf: await res.arrayBuffer(), ...decodeMeta(res.headers.get('x-housey-model')) };
  }

  async status(signal?: AbortSignal): Promise<SourceStatus[]> {
    const res = await call('/api/models/status', { signal: within(REQUEST_TIMEOUT_MS, signal) });
    const body = (await res.json()) as StatusReply;
    // an older server answers only the token: that is Sketchfab, nothing else is known to work
    return body.sources ?? [{ id: 'sketchfab', ready: body.tokenConfigured === true }];
  }
}
