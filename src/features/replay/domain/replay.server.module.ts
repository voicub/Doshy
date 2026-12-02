import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/time-machine/domain/time-machine.server.module';
import { ReplayHistoryGateway } from '@/features/replay/data/replay-history.gateway';
import { ReplayHistoryUseCase } from '@/features/replay/data/replay-history.usecase';
import type { IReplayHistoryGateway } from './replay-history.gateway.interface';
import type { IReplayHistoryUseCase } from './replay-history.usecase.interface';
import { REPLAY_TYPES } from './replay.types';

export const ReplayServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IReplayHistoryGateway>(REPLAY_TYPES.HistoryGateway).to(ReplayHistoryGateway);
  options.bind<IReplayHistoryUseCase>(REPLAY_TYPES.HistoryUseCase).to(ReplayHistoryUseCase);
});
registerModule(ReplayServerModule);
