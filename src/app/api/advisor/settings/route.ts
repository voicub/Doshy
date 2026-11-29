import { getInjection } from '@/core/di/container.server';
import '@/features/advisor/domain/advisor.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IAdvisorSettingsUseCase } from '@/features/advisor/domain/advisor-settings.usecase.interface';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The advisor settings and whether an ENTSO-E token is saved (the token itself never leaves the server). */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const settings = getInjection<IAdvisorSettingsUseCase>(ADVISOR_TYPES.SettingsUseCase);
  return http.handle(req, {}, (scope) => http.reply(settings.get(scope)));
}

export function PUT(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const settings = getInjection<IAdvisorSettingsUseCase>(ADVISOR_TYPES.SettingsUseCase);
  return http.handle(req, { write: true }, async (scope) =>
    http.reply(settings.save(scope, await http.readJson(req, 16_384))),
  );
}
