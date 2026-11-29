import type { DbScope } from '@/core/services/db/database.service.interface';
import type { GuestCaller, GuestFile } from './guest-access.usecase.interface';

/**
 * The replies of the guest routes. Every answer says `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `nosniff` and no referrer. A refusal (or a surprise) becomes the
 * plain reply, never a stack trace and never anything that names the link.
 */
export interface IGuestHttpService {
  /** Runs a guest route with the scope and the caller of the request. */
  handle(
    req: Request,
    run: (ctx: { scope: DbScope; caller: GuestCaller }) => Promise<Response> | Response,
  ): Promise<Response>;
  json(data: unknown, status?: number, extra?: Record<string, string>): Response;
  /** A JSON reply made of text that is already JSON (the plan is megabytes). */
  jsonText(text: string): Response;
  /** A stored file, sandboxed so nothing in it can run. */
  file(file: GuestFile): Response;
  /** The same-origin check of a change (403 for a request from another site). */
  checkSameOrigin(req: Request): void;
  readJson(req: Request, max: number): Promise<unknown>;
}
