import { getInjection } from '@/core/di/container.server';
import '@/features/guests/domain/guests.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IGuestLinksUseCase } from '@/features/guests/domain/guest-links.usecase.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY = 4096;

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  links: getInjection<IGuestLinksUseCase>(GUESTS_TYPES.LinksUseCase),
});

/** The owner's list of a plan's guest links (`?dashboard=<id>`): label, expiry, last used. Never a token or a hash: the address exists in the clear only when it is made. */
export function GET(req: Request) {
  const { http, links } = services();
  return http.handle(req, {}, (scope) =>
    http.reply({ links: links.list(scope, new URL(req.url).searchParams.get('dashboard') ?? '') }),
  );
}

/** Make a link: `{ dashboardId, label?, pin?, expires: "1h" | "1d" | "7d" | "never", live?, location? }` -> 201 `{ link, token }` (the token is shown once). Same-origin only, like every /api/db write. */
export function POST(req: Request) {
  const { http, links } = services();
  return http.handle(req, { write: true }, async (scope) =>
    http.reply(await links.create(scope, await http.readJson(req, MAX_BODY)), 201),
  );
}
