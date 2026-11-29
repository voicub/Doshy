import { getInjection } from '@/core/di/container.server';
import '@/features/plans/domain/plans.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';
import { MAX_IDENTITY_BODY } from '@/features/plans/domain/plans.constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const services = () => ({
  http: getInjection<IHttpService>(HTTP_TYPES.HttpService),
  plans: getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase),
});

/** Body: any of `{ name, icon, color, description }`. `{ dashboard }`; 409 `name_taken`. */
export function PATCH(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, { write: true }, async (scope) => {
    const id = parseDashboardId((await ctx.params).id);
    return http.reply({
      dashboard: plans.patch(scope, id, await http.readJson(req, MAX_IDENTITY_BODY)),
    });
  });
}

/** Delete (kept for 7 days, see `POST .../undelete`). 409 `is_default` for the home plan, `last_plan` for the only plan. */
export function DELETE(req: Request, ctx: Ctx) {
  const { http, plans } = services();
  return http.handle(req, { write: true }, async (scope) => {
    plans.remove(scope, parseDashboardId((await ctx.params).id));
    return http.reply({ ok: true });
  });
}
