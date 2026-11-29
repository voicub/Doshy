import { getInjection } from '@/core/di/container.server';
import '@/features/site/domain/site.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';
import type { ISiteDataUseCase } from '@/features/site/domain/site-data.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A cold fetch asks OpenStreetMap, which can take a minute: the answer is cached for 30 days afterwards.
export const maxDuration = 200;

/**
 * `GET /api/site/data?lat=&lon=&radius=` answers `SiteData` (src/features/site/domain/site.model.ts): the buildings, trees, areas and roads around a point from OpenStreetMap and the
 * ground height from Open-Meteo, in metres about the point. `&fresh=1` skips the cache, but only when the dashboard itself asks (a browser on the same origin).
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const explicit =
    req.headers.get('sec-fetch-site') === 'same-origin' || req.headers.get('origin') !== null;
  const answer = await getInjection<ISiteDataUseCase>(SITE_TYPES.DataUseCase).load(
    new URL(req.url).searchParams,
    explicit,
  );
  return answer.ok ? http.reply(answer.value) : http.reply({ error: answer.error }, answer.status);
}
