import { getInjection } from '@/core/di/container.server';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { MAX_MOBILE_BODY } from '@/features/mobile/domain/mobile-dashboards.constants';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  dashboards: getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase),
});

/** Every mobile dashboard in the owner's order, without its cards: `{ dashboards: [{ id, name, icon, sort, rev, updatedAt, cards }] }`. */
export function GET(req: Request) {
  const { http, dashboards } = services();
  return http.handle(req, {}, (scope) => http.reply({ dashboards: dashboards.list(scope) }));
}

/**
 * Create one: `{ name?, template?: 'blank'|'overview'|'lights'|'rooms'|'climate'|'security', planId?, haConnection? }`. 201 `{ dashboard }`; 409 `too_many` (24).
 * `planId` links a plan (its rooms fill the Rooms card); without a name the template's is used, made unique.
 */
export function POST(req: Request) {
  const { http, dashboards } = services();
  return http.handle(req, { write: true }, async (scope) =>
    http.reply(
      { dashboard: dashboards.create(scope, await http.readJson(req, MAX_MOBILE_BODY)) },
      201,
    ),
  );
}
