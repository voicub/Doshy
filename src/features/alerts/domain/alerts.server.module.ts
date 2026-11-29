import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { HaWebSocket } from '@/core/services/home-assistant/ha-server.utils';
import { NotificationsGateway } from '@/features/alerts/data/notifications.gateway';
import { NotificationsUseCase } from '@/features/alerts/data/notifications.usecase';
import { ALERTS_TYPES } from './alerts.types';
import type { INotificationsGateway } from './notifications.gateway.interface';
import type { INotificationsUseCase } from './notifications.usecase.interface';

export const AlertsServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind(ALERTS_TYPES.SocketFactory).toConstantValue(HaWebSocket);
  options.bind<INotificationsGateway>(ALERTS_TYPES.NotificationsGateway).to(NotificationsGateway);
  options.bind<INotificationsUseCase>(ALERTS_TYPES.NotificationsUseCase).to(NotificationsUseCase);
});
registerModule(AlertsServerModule);
