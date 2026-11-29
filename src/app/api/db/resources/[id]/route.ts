import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { IResourcesUseCase } from '@/features/models/domain/resources.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  resources: getInjection<IResourcesUseCase>(MODELS_TYPES.ResourcesUseCase),
});

/**
 * The file itself, with its stored type. The ETag is the content hash. `?h=<hash>` (from the list) pins the URL to those exact contents, so the reply
 * may be cached for a year; without it the browser revalidates each time (a 304 costs nothing: the contents are only read when they are sent).
 */
export function GET(req: Request, ctx: Ctx) {
  const { http, resources } = services();
  return http.handle(req, {}, async (scope) => {
    const id = (await ctx.params).id;
    const pin = new URL(req.url).searchParams.get('h');
    const headersFor = (hash: string) => ({
      etag: `"${hash}"`,
      'cache-control': pin === hash ? 'private, max-age=31536000, immutable' : 'private, no-cache',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "sandbox; default-src 'none'", // an uploaded file is data, never a page
    });
    const known = resources.info(scope, id);
    if (req.headers.get('if-none-match') === `"${known.hash}"`)
      return new Response(null, { status: 304, headers: headersFor(known.hash) });
    const r = resources.file(scope, id);
    return bytesResponse(r.data, {
      headers: {
        ...headersFor(r.info.hash),
        'content-type': r.info.mime,
        'content-length': String(r.info.size),
      },
    });
  });
}

export function DELETE(req: Request, ctx: Ctx) {
  const { http, resources } = services();
  return http.handle(req, { write: true }, async (scope) => {
    resources.remove(scope, (await ctx.params).id);
    return http.reply({ ok: true });
  });
}
