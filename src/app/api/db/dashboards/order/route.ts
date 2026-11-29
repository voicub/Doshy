import { getInjection } from '@/core/di/container.server';
import '@/features/plans/domain/plans.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { MAX_ORDER_BODY } from '@/features/plans/domain/plans.constants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The order to show the plans in. Body `{ ids }`: those first, in that order; any plan not listed follows. */
export function PUT(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const plans = getInjection<IPlansUseCase>(PLANS_TYPES.PlansUseCase);
  return http.handle(req, { write: true }, async (scope) => {
    plans.reorder(scope, await http.readJson(req, MAX_ORDER_BODY));
    return http.reply({ ok: true });
  });
}
