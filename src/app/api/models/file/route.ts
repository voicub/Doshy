import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { fileProblem, parseFileCredit } from '@/features/models/domain/model-file-credit.utils';
import { MAX_LOCAL_BYTES } from '@/features/models/domain/model-file.utils';
import { fail } from '@/features/models/domain/model-library.errors';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { failureResponse, modelResponse } from '@/app/api/models/models-reply.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FILE_TYPES = ['application/octet-stream'];

/**
 * "From my computer": the body is the file itself (a .glb, a .gltf, or a zip of a .gltf with its files; the kind is read from its bytes), sent as
 * `application/octet-stream`. The credit is the query: `name`, `author`, `authorUrl`, `sourceUrl`, `license`, `licenseLabel`, `confirmed=1`. The reply is the
 * cleaned glb with the attribution and report in `x-housey-model`, exactly like `/api/models/import`. Not octet-stream is 415, over 100 MB is 413, a credit
 * that is not complete is 400 (before the body is read), a damaged or unusable model is 422, too many in a minute is 429.
 */
export async function POST(request: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  return http.handle(request, {}, async () => {
    http.requireType(request, FILE_TYPES);
    const credit = parseFileCredit(new URL(request.url).searchParams);
    if (typeof credit === 'string') return failureResponse(fail('bad_request', credit));
    const problem = fileProblem(credit);
    if (problem) return failureResponse(fail('bad_request', problem));
    const { data } = await http.readBytes(request, FILE_TYPES, MAX_LOCAL_BYTES);
    const r = await library.upload(data, credit);
    return 'error' in r ? failureResponse(r) : modelResponse(r);
  });
}
