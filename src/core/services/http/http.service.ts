import { injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/connection.utils';
import type { IHttpService } from './http.service.interface';
import {
  contentType,
  handle,
  readBody,
  readJson,
  refuse,
  reply,
  replyRaw,
  type RouteOptions,
} from './http.utils';

/** Wraps the helpers of http.utils.ts so routes and tests get them through the container. */
@injectable()
export class HttpService implements IHttpService {
  handle(
    req: Request,
    opts: RouteOptions,
    fn: (scope: DbScope) => Promise<Response> | Response,
  ): Promise<Response> {
    return handle(req, opts, fn);
  }

  refuse(req: Request, rate?: 'write'): Response | null {
    return refuse(req, rate);
  }

  reply(data: unknown, status = 200): Response {
    return reply(data, status);
  }

  replyRaw(text: string, status = 200): Response {
    return replyRaw(text, status);
  }

  readJson(req: Request, max: number): Promise<unknown> {
    return readJson(req, max);
  }

  requireType(req: Request, types: readonly string[]): string {
    return contentType(req, types);
  }

  async readBytes(
    req: Request,
    types: readonly string[],
    max: number,
  ): Promise<{ type: string; data: Buffer }> {
    const type = contentType(req, types);
    return { type, data: await readBody(req, max) };
  }
}
