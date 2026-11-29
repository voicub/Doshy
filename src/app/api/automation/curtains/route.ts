import { getInjection } from '@/core/di/container.server';
import '@/features/appliances/domain/appliances.server.module';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { APPLIANCES_TYPES } from '@/features/appliances/domain/appliances.types';
import type { ICurtainAutomationUseCase } from '@/features/appliances/domain/curtain-automation.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * What the dawn rule did last, for the curtain inspector: `{ items: { [itemId]: { at, action: "close" | "open" | "skip", why } }, running, off, haConfigured }`.
 * `running` is false until the dashboard server has been restarted after the rule was installed, when HOUSEY_AUTOMATION=off, or without Home Assistant.
 */
export function GET(req: Request) {
  const http = getInjection<IHttpService>(HTTP_TYPES.HttpService);
  const curtains = getInjection<ICurtainAutomationUseCase>(
    APPLIANCES_TYPES.CurtainAutomationUseCase,
  );
  return http.handle(req, {}, (scope) => http.reply(curtains.status(scope)));
}
