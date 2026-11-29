import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { HistoryHttpRepository } from '@/features/live/data/history.http.repository';
import type { IHistoryRepository } from './history.repository.interface';
import { LIVE_TYPES } from './live.types';

export const LiveModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHistoryRepository>(LIVE_TYPES.HistoryRepository).to(HistoryHttpRepository);
});
