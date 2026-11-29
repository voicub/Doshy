import { getInjection } from '@/core/di/container.server';
import '@/features/plans/domain/plans.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Bring a deleted plan back (within 7 days of deleting it). `{ dashboard }`; 410 `gone` when it was deleted longer ago. */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const plans = getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase);
  return http.handle(req, { write: true }, async (scope) =>
    http.reply({ dashboard: plans.undelete(scope, parseDashboardId((await ctx.params).id)) }),
  );
}
