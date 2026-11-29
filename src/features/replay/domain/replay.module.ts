import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { replayStateService } from '@/features/replay/application/replay-state.service';
import { ReplayHistoryHttpRepository } from '@/features/replay/data/replay-history.http.repository';
import type { IReplayHistoryRepository } from './replay-history.repository.interface';
import type { IReplayState } from './replay-state.service.interface';
import { REPLAY_TYPES } from './replay.types';

export const ReplayModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IReplayState>(REPLAY_TYPES.State).toConstantValue(replayStateService);
  options
    .bind<IReplayHistoryRepository>(REPLAY_TYPES.HistoryRepository)
    .to(ReplayHistoryHttpRepository);
});
registerModule(ReplayModule);
