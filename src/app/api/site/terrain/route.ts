import { getInjection } from '@/core/di/container.server';
import '@/features/site/domain/site.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';
import type { ISiteTerrainUseCase } from '@/features/site/domain/site-terrain.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A cold load downloads up to 9 tiles of about 70 KB each from AWS.
export const maxDuration = 60;

/**
 * `GET /api/site/terrain?lat=&lon=&radius=&n=` answers `{ terrain, zoom, tiles, attribution }`: the ground height around a point from AWS Terrain Tiles as a
 * `SiteTerrain` of n x n nodes (n odd, 33 to 257), metres relative to the ground at the point. The tiles are fetched by this server and cached on disk.
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const answer = await getInjection<ISiteTerrainUseCase>(SITE_TYPES.TerrainUseCase).load(
    new URL(req.url).searchParams,
  );
  return answer.ok ? http.reply(answer.value) : http.reply({ error: answer.error }, answer.status);
}
