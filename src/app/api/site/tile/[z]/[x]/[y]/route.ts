import { getInjection } from '@/core/di/container.server';
import '@/features/site/domain/site.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';
import type { ISiteTileUseCase } from '@/features/site/domain/site-tile.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One map tile: `GET /api/site/tile/{z}/{x}/{y}[?layer=streets]` answers the picture (default: the satellite provider set by SITE_TILE_URL; `streets` is fixed to OpenStreetMap). Only integers from the path reach the provider's URL; pictures are cached on disk, one folder per provider. */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ z: string; x: string; y: string }> },
) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const { z, x, y } = await ctx.params;
  const answer = await getInjection<ISiteTileUseCase>(SITE_TYPES.TileUseCase).load(
    new URL(req.url).searchParams.get('layer'),
    z,
    x,
    y,
  );
  if (!answer.ok) {
    const res = http.reply({ error: answer.error }, answer.status);
    for (const [name, value] of Object.entries(answer.headers ?? {})) res.headers.set(name, value);
    return res;
  }
  return new Response(Buffer.from(answer.bytes), {
    headers: {
      'content-type': answer.type,
      'cache-control': 'public, max-age=604800',
      'x-content-type-options': 'nosniff',
      'x-tile-credit': answer.credit,
      'x-tile-max-zoom': String(answer.maxZoom),
    },
  });
}
