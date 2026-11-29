import { getInjection } from '@/core/di/container.server';
import '@/features/plans/domain/plans.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';
import { planText } from '@/features/plans/domain/plan-input.utils';
import { MAX_ID_BODY } from '@/features/plans/domain/plans.constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Make a saved version of this plan its working plan. Body `{ id }`. Replies with the new working plan (same shape as GET .../plan). */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const plans = getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase);
  return http.handle(req, { write: true }, async (scope) => {
    const dashboardId = parseDashboardId((await ctx.params).id);
    return http.replyRaw(
      planText(plans.restore(scope, dashboardId, await http.readJson(req, MAX_ID_BODY))),
    );
  });
}
