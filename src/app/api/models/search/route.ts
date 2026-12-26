import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { parseFinderQuery } from '@/features/models/domain/home-model-filters.utils';
import { fail } from '@/features/models/domain/model-library.errors';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { failureResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Searches the free model libraries. Cars (Sketchfab only): `?q=&cursor=&heavy=1`. The finder:
 * `?scope=home&source=all|sketchfab|polyhaven|polypizza|smithsonian|khronos|nasa&filter=&q=&lic=&maxTris=&pbr=1&cursor=`
 * (no `source` means Sketchfab, as before the finder had libraries). The finder replies `ModelSearchPage`: hits scored best first, the page link of
 * the next page, and one report per library so a library that failed is named next to the others' results.
 */
export async function GET(request: Request) {
  const refused = getInjection<IHttpService>(HTTP_TYPES.HttpService).refuse(request);
  if (refused) return refused;
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  const sp = new URL(request.url).searchParams;
  let r;
  if (sp.get('scope') === 'home') {
    const f = parseFinderQuery(sp);
    if ('error' in f) return failureResponse(fail('bad_request', f.error));
    r = await library.find(f);
  } else {
    r = await library.search({
      q: sp.get('q') ?? '',
      cursor: sp.get('cursor') ?? undefined,
      heavy: sp.get('heavy') === '1',
    });
  }
  if ('error' in r) return failureResponse(r);
  return Response.json(r, { headers: { 'Cache-Control': 'no-store' } });
}
