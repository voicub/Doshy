import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AlertBeepService } from '@/features/alerts/data/alert-beep.service';
import { NotificationsHttpRepository } from '@/features/alerts/data/notifications.http.repository';
import { NotificationsSeenLocalRepository } from '@/features/alerts/data/notifications-seen.local.repository';
import type { IAlertBeepService } from './alert-beep.service.interface';
import { ALERTS_TYPES } from './alerts.types';
import type { INotificationsClient } from './notifications.http.repository.interface';
import type { INotificationsSeenRepository } from './notifications-seen.repository.interface';

export const AlertsModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IAlertBeepService>(ALERTS_TYPES.Beep).to(AlertBeepService);
  options
    .bind<INotificationsClient>(ALERTS_TYPES.NotificationsClient)
    .to(NotificationsHttpRepository);
  options
    .bind<INotificationsSeenRepository>(ALERTS_TYPES.NotificationsSeenRepository)
    .to(NotificationsSeenLocalRepository);
});
registerModule(AlertsModule);
