import { getInjection } from '@/core/di/container.server';
import '@/features/homes/domain/homes.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { MAX_HOME_BODY } from '@/features/homes/domain/homes.constants';
import { HOMES_TYPES } from '@/features/homes/domain/homes.types';
import type { IHomesUseCase } from '@/features/homes/domain/homes.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  homes: getInjection<IHomesUseCase>(HOMES_TYPES.HomesUseCase),
});

/**
 * The homes (Home Assistants) this Doshy can show: `{ main: { name, configured }, homes: [{ id, name, url, hint, createdAt, lastOkAt, lastError, needsToken, plans }], locked }`.
 * `main` is the one from the server's own settings (HA_URL / HA_TOKEN or the add-on). There is never a token in this answer, not even a sealed one: only `hint`, the last 4 characters.
 */
export function GET(req: Request) {
  const { http, homes } = services();
  return http.handle(req, {}, (scope) => http.reply(homes.overview(scope)));
}

/** Add a home: `{ name, url, token }` -> 201 `{ home }`. Same-origin only, at most 10 tries a minute, refused when the server has switched extra homes off. */
export function POST(req: Request) {
  const { http, homes } = services();
  return http.handle(req, { connect: true }, async (scope) => {
    homes.assertEditable();
    return http.reply(
      { home: await homes.add(scope, await http.readJson(req, MAX_HOME_BODY)) },
      201,
    );
  });
}
