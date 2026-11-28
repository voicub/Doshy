import { REQUEST_TIMEOUT_MS, timedOut, within } from '@/core/utils/request-timeout.utils';
import { isStaleAnswer } from '@/core/services/http/stale-answer.utils';

/** The transport of every call the browser makes to /api/db/*: one `request` with a deadline, and the errors it turns answers into. */

/** The server could not be reached or is struggling (offline, restarting, rate limited): the same request is worth trying again later. */
export class NetError extends Error {}

/** The server understood and said no (too big, not allowed, bad request): sending the same thing again will not help. */
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** A plan as the server holds it: the revision, when it changed, the client's persist version, and the plan itself (a JSON value). */
export type ServerPlan = { rev: number; updatedAt: number; format: number; plan: unknown };
/** Another device saved first. `server` is its copy (null only if the server has no plan any more). */
export class ConflictError extends ApiError {
  server: ServerPlan | null;
  constructor(server: ServerPlan | null) {
    super(409, 'conflict', 'Someone saved a newer version of this plan first.');
    this.server = server;
  }
}

type ErrorBody = { error?: unknown; code?: unknown; server?: ServerPlan | null };

export async function request(
  path: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(path, { cache: 'no-store', ...init, signal: within(timeoutMs, init.signal) });
  } catch {
    throw new NetError('The server cannot be reached.'); // also a request nobody answered in time: the retry and offline banner are the same
  }
  // The offline worker (public/sw.js) answered from its cache because the network failed: that copy may be older than this device's own saved revision, so it counts as "server unreachable" (docs/offline.md).
  if (isStaleAnswer(res.headers)) throw new NetError('The server cannot be reached.');
  if (res.ok || res.status === 304) return res;
  const body: ErrorBody = await res.json().catch(() => ({}));
  const message =
    typeof body.error === 'string' ? body.error : `The server answered ${res.status}.`;
  if (res.status >= 500 || res.status === 429 || res.status === 408) throw new NetError(message);
  if (res.status === 409 && body.code === 'conflict') throw new ConflictError(body.server ?? null);
  throw new ApiError(res.status, typeof body.code === 'string' ? body.code : 'error', message);
}

export const sendJson = (method: string, body: unknown, keepalive?: boolean): RequestInit => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
  keepalive,
});

export const asJson = async <T>(
  path: string,
  init?: RequestInit,
  timeoutMs?: number,
): Promise<T> => {
  const res = await request(path, init, timeoutMs);
  try {
    return await res.json();
  } catch (e) {
    throw timedOut(e) ? new NetError('The server stopped answering.') : e; // the deadline also covers reading the body
  }
};
