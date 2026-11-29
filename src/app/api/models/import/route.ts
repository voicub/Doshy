import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { failureResponse, modelResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Downloads one Sketchfab model by uid. Body `{ uid }`; replies the glb with its attribution in `x-housey-model`. */
export async function POST(request: Request) {
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  const body: unknown = await request.json().catch(() => null);
  const r = await library.download(body);
  if ('error' in r) return failureResponse(r);
  return modelResponse(r);
}
