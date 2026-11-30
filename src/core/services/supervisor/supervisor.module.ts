import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { SupervisorService } from './supervisor.service';
import type { ISupervisorService } from './supervisor.service.interface';
import { SUPERVISOR_TYPES } from './supervisor.types';

export const SupervisorModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ISupervisorService>(SUPERVISOR_TYPES.SupervisorService).to(SupervisorService);
});
registerModule(SupervisorModule);
