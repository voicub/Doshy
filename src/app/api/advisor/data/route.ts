import { getInjection } from '@/core/di/container.server';
import '@/features/advisor/domain/advisor.server.module';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IAdvisorDataUseCase } from '@/features/advisor/domain/advisor-data.usecase.interface';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** `?lat=&lon=` (both, optional): prices, solar and weather for the home, read only. Shape and limits: docs/advisor.md. */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const data = getInjection<IAdvisorDataUseCase>(ADVISOR_TYPES.DataUseCase);
  return http.handle(req, {}, async (scope) => http.reply(await data.load(req, scope)));
}
