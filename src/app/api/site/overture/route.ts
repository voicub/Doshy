import { getInjection } from '@/core/di/container.server';
import '@/features/site/domain/site.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { SITE_TYPES } from '@/features/site/domain/site.types';
import type { ISiteOvertureUseCase } from '@/features/site/domain/site-overture.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A cold load reads up to 9 tiles out of Overture's archive with a few range requests each.
export const maxDuration = 90;

/**
 * `GET /api/site/overture?lat=&lon=&radius=` answers `{ release, buildings, tiles, failed, withHeight, attribution }`: the buildings around a point from Overture Maps'
 * current release as `SiteBuilding`s (metres about the point, x east, y south). The tiles are read by this server (HTTP range requests into Overture's PMTiles
 * archive) and cached on disk.
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const overture = getInjection<ISiteOvertureUseCase>(SITE_TYPES.OvertureUseCase);
  const answer = await overture.load(new URL(req.url).searchParams);
  return answer.ok ? http.reply(answer.value) : http.reply({ error: answer.error }, answer.status);
}
