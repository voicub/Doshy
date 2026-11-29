import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { RoutinesGateway } from '@/features/routines/data/routines.gateway';
import { RoutinesUseCase } from '@/features/routines/data/routines.usecase';
import type { IRoutinesGateway } from './routines.gateway.interface';
import { ROUTINES_TYPES } from './routines.types';
import type { IRoutinesUseCase } from './routines.usecase.interface';

export const RoutinesServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IRoutinesGateway>(ROUTINES_TYPES.Gateway).to(RoutinesGateway);
  options.bind<IRoutinesUseCase>(ROUTINES_TYPES.UseCase).to(RoutinesUseCase);
});
registerModule(RoutinesServerModule);
