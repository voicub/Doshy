import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AnomalyHistoryHttpRepository } from '@/features/anomaly/data/anomaly-history.http.repository';
import { AnomalyScanUseCase } from '@/features/anomaly/data/anomaly-scan.usecase';
import type { IAnomalyHistoryClient } from './anomaly-history.http.repository.interface';
import type { IAnomalyScanUseCase } from './anomaly-scan.usecase.interface';
import { ANOMALY_TYPES } from './anomaly.types';

export const AnomalyModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IAnomalyHistoryClient>(ANOMALY_TYPES.HistoryClient).to(AnomalyHistoryHttpRepository);
  options.bind<IAnomalyScanUseCase>(ANOMALY_TYPES.ScanUseCase).to(AnomalyScanUseCase);
});
registerModule(AnomalyModule);
