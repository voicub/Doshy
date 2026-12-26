import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { failureResponse, modelResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Downloads the best matching real model for a catalogue car (needs SKETCHFAB_TOKEN). Body `{ carId, skip?: uid[], heavy? }`; replies the glb with its attribution in `x-housey-model`. */
export async function POST(request: Request) {
  const refused = getInjection<IHttpService>(HTTP_TYPES.HttpService).refuse(request);
  if (refused) return refused;
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  const body: unknown = await request.json().catch(() => null);
  const r = await library.auto(body);
  if ('error' in r) return failureResponse(r);
  return modelResponse(r);
}
