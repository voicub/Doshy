import { getInjection } from '@/core/di/container.server';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { parseMobileId } from '@/features/mobile/domain/mobile-dashboard-input.utils';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** A copy ("<name> copy") with the same cards and look, at the end of the list. 201 `{ dashboard }`. */
export function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const dashboards = getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase);
  return http.handle(req, { write: true }, async (scope) =>
    http.reply(
      { dashboard: dashboards.duplicate(scope, parseMobileId((await ctx.params).id)) },
      201,
    ),
  );
}
