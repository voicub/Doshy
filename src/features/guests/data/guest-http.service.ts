import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import { HttpError } from '@/core/services/http/http.errors';
import { checkSameOrigin, readJson } from '@/core/services/http/http.utils';
import type {
  GuestCaller,
  GuestFile,
} from '@/features/guests/domain/guest-access.usecase.interface';
import { GuestError } from '@/features/guests/domain/guest.errors';
import type { IGuestHttpService } from '@/features/guests/domain/guest-http.service.interface';
import { clientAddress } from '@/features/guests/domain/guest-limits.utils';

const HEADERS = {
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

/** Who is asking: the address behind the proxy, the cookie and whether the page came over https. */
function callerOf(req: Request): GuestCaller {
  return {
    address: clientAddress(req.headers),
    cookie: req.headers.get('cookie'),
    secure: new URL(req.url).protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https',
  };
}

@injectable()
export class GuestHttpService implements IGuestHttpService {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  /** Run a handler; a refusal (or a surprise) becomes the plain reply, never a stack trace and never anything that names the link. */
  async handle(
    req: Request,
    run: (ctx: { scope: DbScope; caller: GuestCaller }) => Promise<Response> | Response,
  ): Promise<Response> {
    try {
      return await run({ scope: this.database.scopeOf(req), caller: callerOf(req) });
    } catch (e) {
      if (e instanceof GuestError)
        return this.json(
          { error: e.message, code: e.code },
          e.status,
          e.retryAfter ? { 'retry-after': String(e.retryAfter) } : {},
        );
      if (e instanceof HttpError) return this.json({ error: e.message, code: e.code }, e.status);
      console.error('doshy guest: unexpected error'); // no detail on purpose: it could hold the address
      return this.json(
        { error: 'Something went wrong. Try again in a moment.', code: 'server_error' },
        500,
      );
    }
  }

  json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
    return new Response(JSON.stringify(data), {
      status,
      headers: { ...HEADERS, 'content-type': 'application/json', ...extra },
    });
  }

  jsonText(text: string): Response {
    return new Response(text, { headers: { ...HEADERS, 'content-type': 'application/json' } });
  }

  file(file: GuestFile): Response {
    return bytesResponse(file.data, {
      headers: {
        ...HEADERS,
        'content-type': file.mime,
        'content-length': String(file.size),
        'content-security-policy': "sandbox; default-src 'none'",
      },
    });
  }

  checkSameOrigin(req: Request): void {
    checkSameOrigin(req);
  }

  readJson(req: Request, max: number): Promise<unknown> {
    return readJson(req, max);
  }
}
