import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Tells the page which libraries can be used: `{ tokenConfigured, sources: [{ id, ready }] }`. Whether a key is set, never the key itself. */
export async function GET(request: Request) {
  const refused = getInjection<IHttpService>(HTTP_TYPES.HttpService).refuse(request);
  if (refused) return refused;
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  return Response.json(library.status(), { headers: { 'Cache-Control': 'no-store' } });
}
