import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AnomalyHistoryGateway } from '@/features/anomaly/data/anomaly-history.gateway';
import { AnomalyUseCase } from '@/features/anomaly/data/anomaly.usecase';
import type { IAnomalyHistoryGateway } from './anomaly-history.gateway.interface';
import type { IAnomalyUseCase } from './anomaly.usecase.interface';
import { ANOMALY_TYPES } from './anomaly.types';

export const AnomalyServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IAnomalyHistoryGateway>(ANOMALY_TYPES.HistoryGateway).to(AnomalyHistoryGateway);
  options.bind<IAnomalyUseCase>(ANOMALY_TYPES.UseCase).to(AnomalyUseCase);
});
registerModule(AnomalyServerModule);
