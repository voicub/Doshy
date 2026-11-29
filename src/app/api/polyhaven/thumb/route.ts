import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import { getInjection } from '@/core/di/container.server';
import '@/features/polyhaven/domain/polyhaven.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import type { IPolyHavenUseCase } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A small preview picture: `GET /api/polyhaven/thumb?id=&w=128|256&v=<picture version>`. Kept on disk; with `v` the browser may keep it for a year (a new picture has a new `v`). */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const polyHaven = getInjection<IPolyHavenUseCase>(POLYHAVEN_TYPES.UseCase);
  const p = new URL(req.url).searchParams;
  const r = await polyHaven.thumb(p.get('id'), p.get('w'), p.get('v'));
  if (!r.ok) return http.reply(r.body, r.status);
  const { bytes, mime, versioned } = r.value;
  return bytesResponse(bytes, {
    headers: {
      'content-type': mime,
      'cache-control': versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}
