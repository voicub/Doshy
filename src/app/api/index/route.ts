import { getInjection } from '@/core/di/container.server';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * What Home Assistant's integration may learn about this Doshy (docs/home-assistant.md): `{ app: "doshy", version, mobile: [{ id, name, icon }], plans: [{ id, name, icon }], defaultPlanId }`.
 * Names and icons only: no cards, entities, states or secrets. It is a server-to-server read (no Origin header, which is fine); a browser on another site is still refused.
 */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const dashboards = getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase);
  return http.handle(req, {}, (scope) =>
    http.reply(dashboards.siteIndex(scope, process.env.NEXT_PUBLIC_DOSHY_VERSION ?? '')),
  );
}
