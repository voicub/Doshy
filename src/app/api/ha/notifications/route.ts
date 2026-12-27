import { getInjection } from '@/core/di/container.server';
import '@/features/alerts/domain/alerts.server.module';
import { haProblem } from '@/core/services/home-assistant/ha-log-throttle.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { ALERTS_TYPES } from '@/features/alerts/domain/alerts.types';
import type { INotificationsUseCase } from '@/features/alerts/domain/notifications.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * HA's persistent notifications (read-only; they are only on its WebSocket API, not in /states). Cached 10 s (`?fresh=1` skips the cache, used right after a dismiss).
 * While Home Assistant does not answer the last good list is served: `{ notifications, stale: true, staleAt }` (up to 30 minutes old); with none, `{ notifications: [], error: true }`.
 */
export async function GET(req: Request) {
  const notifications = getInjection<INotificationsUseCase>(ALERTS_TYPES.NotificationsUseCase);
  try {
    const { notifications: list, staleAt } = await notifications.list(req, {
      fresh: new URL(req.url).searchParams.has('fresh'),
    });
    return Response.json(
      staleAt === undefined
        ? { notifications: list }
        : { notifications: list, stale: true, staleAt },
    );
  } catch (e) {
    if (e instanceof HttpError)
      return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
    haProblem('notifications', e); // one line per incident: the cache already reported a failed read, this only adds what it never saw (HA not set up)
    return Response.json({ notifications: [], error: true });
  }
}
