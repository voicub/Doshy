import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { failureResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Searches Sketchfab for downloadable models: `?q=&cursor=&heavy=1`. */
export async function GET(request: Request) {
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  const sp = new URL(request.url).searchParams;
  const r = await library.search({
    q: sp.get('q') ?? '',
    cursor: sp.get('cursor') ?? undefined,
    heavy: sp.get('heavy') === '1',
  });
  if ('error' in r) return failureResponse(r);
  return Response.json(r, { headers: { 'Cache-Control': 'no-store' } });
}
