import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { OfflineWorkerService } from '@/features/offline/data/offline-worker.service';
import type { IOfflineWorker } from './offline-worker.service.interface';
import { OFFLINE_TYPES } from './offline.types';

export const OfflineModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IOfflineWorker>(OFFLINE_TYPES.Worker).to(OfflineWorkerService);
});
registerModule(OfflineModule);
