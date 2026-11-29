import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import { getInjection } from '@/core/di/container.server';
import '@/features/polyhaven/domain/polyhaven.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import type { IPolyHavenUseCase } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The file for one asset, fetched from Poly Haven by this server and kept on disk: `GET /api/polyhaven/download?kind=hdri|material|model&id=<asset id>[&res=1k|2k]`.
 * hdri: the Radiance `.hdr` (1k or 2k). material: Doshy's one-file texture (polyhaven-material.utils.ts, colour + roughness + normal at 1k). model: one `.glb` with its
 * pictures packed in (1k textures). The browser then stores it as a resource of its own, so it keeps working without Poly Haven.
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const polyHaven = getInjection<IPolyHavenUseCase>(POLYHAVEN_TYPES.UseCase);
  const p = new URL(req.url).searchParams;
  const r = await polyHaven.download(p.get('kind'), p.get('id'), p.get('res'));
  if (!r.ok) return http.reply(r.body, r.status);
  return bytesResponse(r.value.bytes, {
    headers: {
      'content-type': r.value.mime,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
