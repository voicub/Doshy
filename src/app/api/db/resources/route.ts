import { getInjection } from '@/core/di/container.server';
import { contentType, readBody } from '@/core/services/http/http.utils';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { UPLOAD_CONTENT_TYPES } from '@/features/models/domain/resources.constants';
import type { IResourcesUseCase } from '@/features/models/domain/resources.usecase.interface';
import { maxBytesOf, parseResourceHead } from '@/features/models/domain/resources.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  resources: getInjection<IResourcesUseCase>(MODELS_TYPES.ResourcesUseCase),
});

/** Resources without their contents, newest first: `{ resources, totals }`. `?kind=model|piece|image|city|floor-photo` filters; `?kind=piece&inline=1` adds each piece's parsed JSON as `json`. */
export function GET(req: Request) {
  const { http, resources } = services();
  return http.handle(req, {}, (scope) => {
    const q = new URL(req.url).searchParams;
    return http.reply(
      resources.list(scope, { kind: q.get('kind') ?? undefined, inline: q.get('inline') === '1' }),
    );
  });
}

/**
 * Store a file. The body is the file itself, sent with its own type (`model/gltf-binary`, `application/json` for a piece, `image/png`...).
 * Query: `id`, `kind`, `name?`, `meta?` (a small JSON object). The same contents under another id are stored once. 201 `{ resource }`.
 */
export function POST(req: Request) {
  const { http, resources } = services();
  return http.handle(req, { write: true }, async (scope) => {
    const head = parseResourceHead(new URL(req.url).searchParams);
    const mime = contentType(req, UPLOAD_CONTENT_TYPES);
    const data = await readBody(req, maxBytesOf(head.kind));
    return http.reply({ resource: resources.save(scope, head, mime, data) }, 201);
  });
}
