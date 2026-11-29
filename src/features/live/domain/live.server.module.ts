import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { HistoryGateway } from '@/features/live/data/history.gateway';
import { HistoryUseCase } from '@/features/live/data/history.usecase';
import type { IHistoryGateway } from './history.gateway.interface';
import type { IHistoryUseCase } from './history.usecase.interface';
import { LIVE_TYPES } from './live.types';

export const LiveServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHistoryGateway>(LIVE_TYPES.HistoryGateway).to(HistoryGateway);
  options.bind<IHistoryUseCase>(LIVE_TYPES.HistoryUseCase).to(HistoryUseCase);
});
registerModule(LiveServerModule);
