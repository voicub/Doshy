import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { fail } from '@/features/models/domain/model-library.errors';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { failureResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PICTURES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/**
 * A preview picture of a library's model, fetched by this server so the browser never talks to the library (and Poly Pizza's key never leaves it):
 * `GET /api/models/thumb?source=<id>&u=<encoded picture address>`. Only png, jpeg, webp and gif are passed on.
 */
export async function GET(request: Request) {
  const refused = getInjection<IHttpService>(HTTP_TYPES.HttpService).refuse(request);
  if (refused) return refused;
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  const sp = new URL(request.url).searchParams;
  const r = await library.thumb(sp.get('source') ?? '', sp.get('u') ?? '');
  if ('error' in r) return failureResponse(r);
  if (!PICTURES.includes(r.mime))
    return failureResponse(fail('upstream', 'That preview is not a picture.'));
  return bytesResponse(r.bytes, {
    headers: {
      'Content-Type': r.mime,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
    },
  });
}
