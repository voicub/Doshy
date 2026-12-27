import { inject, injectable } from 'inversify';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { guardedCache } from '@/core/services/home-assistant/ha-guarded-cache.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ALERTS_TYPES } from '@/features/alerts/domain/alerts.types';
import type { Notification } from '@/features/alerts/domain/notification.model';
import type { INotificationsGateway } from '@/features/alerts/domain/notifications.gateway.interface';
import type {
  INotificationsUseCase,
  NotificationsAnswer,
} from '@/features/alerts/domain/notifications.usecase.interface';

const CACHE_MS = 10_000;
const STALE_MAX_MS = 30 * 60_000;

@injectable()
export class NotificationsUseCase implements INotificationsUseCase {
  // One WebSocket round trip per uncached read: browsers asking together share it, a failed read serves the last good list, a Home Assistant that keeps failing is left alone. One entry per home.
  private readonly cache = guardedCache<Notification[]>({
    name: 'notifications',
    ttlMs: CACHE_MS,
    staleMaxMs: STALE_MAX_MS,
    maxEntries: MAX_HOMES + 1,
    breaker: { maxMs: 30_000 },
  });

  constructor(
    @inject(ALERTS_TYPES.NotificationsGateway) private readonly gateway: INotificationsGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async list(req: Request, opts?: { fresh?: boolean }): Promise<NotificationsAnswer> {
    const home = this.ha.resolve(req);
    const { value, staleAt } = await this.cache.get(home.id, () => this.gateway.read(home), {
      fresh: opts?.fresh,
    });
    return staleAt === null ? { notifications: value } : { notifications: value, staleAt };
  }
}
