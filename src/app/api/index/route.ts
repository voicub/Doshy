import { getInjection } from '@/core/di/container.server';
import '@/core/services/supervisor/supervisor.module';
import '@/features/mobile/domain/mobile.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { withIngress } from '@/core/services/supervisor/supervisor-ingress.utils';
import type { ISupervisorService } from '@/core/services/supervisor/supervisor.service.interface';
import { SUPERVISOR_TYPES } from '@/core/services/supervisor/supervisor.types';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * What Home Assistant's integration may learn about this Doshy (docs/home-assistant.md): `{ app: "doshy", version, mobile: [{ id, name, icon }], plans: [{ id, name, icon }], defaultPlanId }`.
 * In the Home Assistant add-on also `ingress` (`/api/hassio_ingress/<token>`, where Home Assistant serves this add-on) and `addonSlug`, so the integration can show Doshy through Home Assistant;
 * when there is no such address, `ingressError` says why in a short code (`not_addon`, `supervisor_unreachable`, `supervisor_timeout`, `supervisor_http_<status>`, `supervisor_bad_body`, `no_ingress`, `bad_ingress_url`).
 * Names, icons, that address and that code only: no cards, entities, states or secrets (the address is useless without a Home Assistant session). It is a server-to-server read (no Origin header, which is fine); a browser on another site is still refused.
 */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const dashboards = getInjection<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase);
  const supervisor = getInjection<ISupervisorService>(SUPERVISOR_TYPES.SupervisorService);
  return http.handle(req, {}, async (scope) =>
    http.reply(
      withIngress(
        dashboards.siteIndex(scope, process.env.NEXT_PUBLIC_DOSHY_VERSION ?? ''),
        await supervisor.ingress(),
      ),
    ),
  );
}
