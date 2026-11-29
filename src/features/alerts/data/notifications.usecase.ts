import { inject, injectable } from 'inversify';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import { ALERTS_TYPES } from '@/features/alerts/domain/alerts.types';
import type { Notification } from '@/features/alerts/domain/notification.model';
import type { INotificationsGateway } from '@/features/alerts/domain/notifications.gateway.interface';
import type { INotificationsUseCase } from '@/features/alerts/domain/notifications.usecase.interface';

const CACHE_MS = 10_000;

@injectable()
export class NotificationsUseCase implements INotificationsUseCase {
  // Each uncached read opens a WebSocket to Home Assistant: the cache also lets browsers asking together share one. One entry per home.
  private readonly cache = ttlCache<Notification[]>(CACHE_MS, MAX_HOMES + 1);

  constructor(
    @inject(ALERTS_TYPES.NotificationsGateway) private readonly gateway: INotificationsGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  async list(req: Request, opts?: { fresh?: boolean }): Promise<Notification[]> {
    const home = this.ha.resolve(req);
    return this.cache.get(home.id, () => this.gateway.read(home), { fresh: opts?.fresh });
  }
}
