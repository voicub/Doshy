import { getInjection } from '@/core/di/container.server';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_ORDER_BODY = 4096;

/** The order to show the dashboards in. Body `{ ids }`: those first, in that order; any dashboard not listed follows. */
export function PUT(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const dashboards = getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase);
  return http.handle(req, { write: true }, async (scope) => {
    dashboards.reorder(scope, await http.readJson(req, MAX_ORDER_BODY));
    return http.reply({ ok: true });
  });
}
