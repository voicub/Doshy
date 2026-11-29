import { getInjection } from '@/core/di/container.server';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import {
  MAX_CONFIRM_BODY,
  MAX_MOBILE_BODY,
} from '@/features/mobile/domain/mobile-dashboards.constants';
import { parseMobileId } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  dashboards: getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase),
});

/** `{ dashboard }` with its cards; 404 when it does not exist (any more). */
export function GET(req: Request, ctx: Ctx) {
  const { http, dashboards } = services();
  return http.handle(req, {}, async (scope) =>
    http.reply({ dashboard: dashboards.get(scope, parseMobileId((await ctx.params).id)) }),
  );
}

/**
 * Body `{ baseRev, name?, icon?, columns?, planId?, haConnection?, accent?, density?, cards? }`. `baseRev` is the `rev` the caller last saw. 200 `{ dashboard }` (the revision only
 * moves when something changed); 409 `{ error, code: "conflict", server: dashboard }` when someone saved in between (nothing is written).
 */
export function PUT(req: Request, ctx: Ctx) {
  const { http, dashboards } = services();
  return http.handle(req, { write: true }, async (scope) => {
    const id = parseMobileId((await ctx.params).id);
    const r = dashboards.save(scope, id, await http.readJson(req, MAX_MOBILE_BODY));
    if (r.ok) return http.reply({ dashboard: r.dashboard });
    return http.reply(
      {
        error: 'Someone saved a newer version of this dashboard first.',
        code: 'conflict',
        server: r.server,
      },
      409,
    );
  });
}

/** Body `{ confirm: true }`. Deleted for 7 days (`POST .../undelete` brings it back): `{ ok: true, undoId }`. */
export function DELETE(req: Request, ctx: Ctx) {
  const { http, dashboards } = services();
  return http.handle(req, { write: true }, async (scope) => {
    const id = parseMobileId((await ctx.params).id);
    const undoId = dashboards.remove(scope, id, await http.readJson(req, MAX_CONFIRM_BODY));
    return http.reply({ ok: true, undoId });
  });
}
