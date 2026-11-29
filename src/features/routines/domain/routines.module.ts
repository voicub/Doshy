import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { RoutinesScanService } from '@/features/routines/application/routines-scan.service';
import { RoutinesHttpRepository } from '@/features/routines/data/routines.http.repository';
import type { IRoutinesClient } from './routines.repository.interface';
import { ROUTINES_TYPES } from './routines.types';
import type { IRoutinesScanService } from './routines-scan.service.interface';

export const RoutinesModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IRoutinesClient>(ROUTINES_TYPES.Client).to(RoutinesHttpRepository);
  options.bind<IRoutinesScanService>(ROUTINES_TYPES.ScanService).to(RoutinesScanService);
});
registerModule(RoutinesModule);
