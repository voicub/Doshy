import { getInjection } from '@/core/di/container.server';
import '@/features/alerts/domain/alerts.server.module';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { errorMessage } from '@/core/utils/guards.utils';
import { ALERTS_TYPES } from '@/features/alerts/domain/alerts.types';
import type { INotificationsUseCase } from '@/features/alerts/domain/notifications.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** HA's persistent notifications (read-only; they are only on its WebSocket API, not in /states). Cached 10 s (`?fresh=1` skips the cache, used right after a dismiss); `{ notifications: [], error: true }` when HA cannot be asked. */
export async function GET(req: Request) {
  const notifications = getInjection<INotificationsUseCase>(ALERTS_TYPES.NotificationsUseCase);
  try {
    return Response.json({
      notifications: await notifications.list(req, {
        fresh: new URL(req.url).searchParams.has('fresh'),
      }),
    });
  } catch (e) {
    if (e instanceof HttpError)
      return getInjection<IHomeAssistantService>(HA_TYPES.HomeAssistantService).failure(e);
    console.error('notifications:', errorMessage(e));
    return Response.json({ notifications: [], error: true });
  }
}
