import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { HomesUseCase } from '@/features/homes/data/homes.usecase';
import { HOMES_TYPES } from './homes.types';
import type { IHomesUseCase } from './homes.usecase.interface';

export const HomesServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHomesUseCase>(HOMES_TYPES.HomesUseCase).to(HomesUseCase);
});
registerModule(HomesServerModule);
