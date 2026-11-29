import { getInjection } from '@/core/di/container.server';
import '@/features/site/domain/site.server.module';
import { bytesResponse } from '@/core/services/http/bytes-response.utils';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { CITY_META_HEADER } from '@/features/site/domain/site-city.model';
import type { ISiteCityUseCase } from '@/features/site/domain/site-city.usecase.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// A cold run downloads up to 25 tiles and builds the mesh (the tool is stopped after 120 s); the answer is cached for 30 days afterwards.
export const maxDuration = 300;

/**
 * `GET /api/site/city?lat=&lon=&tiles=3|5&terrain=0|1&roads=0|1` answers the Vectiler OBJ of the tiles around a point, gzip as stored (content-encoding),
 * with `x-city-meta` saying where it sits. `&fresh=1` skips the cache, but only when the dashboard itself asks (a browser on the same origin).
 */
export async function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const refused = http.refuse(req);
  if (refused) return refused;
  const city = getInjection<ISiteCityUseCase>(SITE_TYPES.CityUseCase);
  const explicit =
    req.headers.get('sec-fetch-site') === 'same-origin' || req.headers.get('origin') !== null;
  const answer = await city.load(new URL(req.url).searchParams, explicit);
  if (!answer.ok) return http.reply({ error: answer.error }, answer.status);
  const { gz, meta } = answer.value;
  return bytesResponse(gz, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'content-encoding': 'gzip',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      [CITY_META_HEADER]: JSON.stringify(meta),
    },
  });
}
