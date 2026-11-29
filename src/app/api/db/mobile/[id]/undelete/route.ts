import { getInjection } from '@/core/di/container.server';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { parseMobileId } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Bring a deleted dashboard back (within 7 days of deleting it). `{ dashboard }`; 410 `gone` when it was deleted longer ago. */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const dashboards = getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase);
  return http.handle(req, { write: true }, async (scope) =>
    http.reply({ dashboard: dashboards.undelete(scope, parseMobileId((await ctx.params).id)) }),
  );
}
