import { getInjection } from '@/core/di/container.server';
import '@/features/homes/domain/homes.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { MAX_HOME_BODY } from '@/features/homes/domain/homes.constants';
import { HOMES_TYPES } from '@/features/homes/domain/homes.types';
import type { IHomesUseCase } from '@/features/homes/domain/homes.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Try a Home Assistant: either a new one (`{ url, token }`) or a saved one (`{ id }`, and optionally `{ url }` to try another address, which needs `{ token }` too: a saved token is never sent
 * to an address it was not saved for). Answers `{ ok: true, version, locationName }` or `{ ok: false, error }` with the reason in plain words; HTTP 400 only for a request that makes no sense.
 */
export function POST(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const homes = getInjection<IHomesUseCase>(HOMES_TYPES.HomesUseCase);
  return http.handle(req, { connect: true }, async (scope) => {
    homes.assertEditable();
    return http.reply(await homes.test(scope, await http.readJson(req, MAX_HOME_BODY)));
  });
}
