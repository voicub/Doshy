import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { parseFinderQuery } from '@/features/models/domain/home-model-filters.utils';
import { fail } from '@/features/models/domain/model-library.errors';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { failureResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Searches Sketchfab for downloadable models: cars `?q=&cursor=&heavy=1`, the finder `?scope=home&filter=&q=&lic=&maxTris=&pbr=1&cursor=`. */
export async function GET(request: Request) {
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  const sp = new URL(request.url).searchParams;
  let r;
  if (sp.get('scope') === 'home') {
    const f = parseFinderQuery(sp);
    if ('error' in f) return failureResponse(fail('bad_request', f.error));
    r = await library.search({
      q: f.q,
      cursor: f.cursor,
      scope: 'home',
      filter: f.filter,
      license: f.license,
      maxTriangles: f.maxTriangles,
      pbr: f.pbr,
    });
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
