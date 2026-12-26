import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { failureResponse, modelResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY = 16 * 1024;

/**
 * Downloads one model, cleans it and replies the glb with its attribution and report in `x-housey-model`. JSON body: `{ uid }` (Sketchfab),
 * `{ source, uid }` (any searchable library), or `{ source: 'url', url, credit }` (a direct file, or a page of Poly Haven, Poly Pizza or the
 * Smithsonian, which the server turns into that library's model and credit). Not JSON is 415, over 16 KB is 413, bad JSON is 400.
 */
export async function POST(request: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  return http.handle(request, {}, async () => {
    const r = await library.download(await http.readJson(request, MAX_BODY));
    return 'error' in r ? failureResponse(r) : modelResponse(r);
  });
}
