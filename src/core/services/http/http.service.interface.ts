import type { DatabaseSync } from 'node:sqlite';
import type { DbScope } from '@/core/services/db/connection.utils';
import type { RouteOptions } from './http.utils';

export type { RouteOptions } from './http.utils';

/**
 * What every API route needs: the same-origin check, the rate limit, plain error replies that never leak internals, bounded
 * JSON bodies and JSON replies. A route resolves this and its use case, and shapes the HTTP reply; nothing else.
 */
export interface IHttpService {
  /** Guards the request, then calls `fn` with the database scope of the request. Errors become plain replies (HttpError keeps its status, anything else is a 500). */
  handle(
    req: Request,
    opts: RouteOptions,
    fn: (scope: DbScope) => Promise<Response> | Response,
  ): Promise<Response>;
  /** `handle` for a route that still works on the connection itself; goes away with the last such route. */
  api(
    req: Request,
    opts: RouteOptions,
    fn: (db: DatabaseSync) => Promise<Response> | Response,
  ): Promise<Response>;
  /** The same-origin check (and the rate limit for a change) for routes `handle` does not wrap: the refusal to send, or null. */
  refuse(req: Request, rate?: 'write'): Response | null;
  reply(data: unknown, status?: number): Response;
  /** A JSON reply made of text that is already JSON (no parse and re-stringify of megabytes). */
  replyRaw(text: string, status?: number): Response;
  /** The JSON body, refused (HttpError 413, 415, 400) when too large, not JSON or the wrong type. */
  readJson(req: Request, max: number): Promise<unknown>;
}
