import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { TwinRegistryGateway } from '@/features/twin-sync/data/twin-registry.gateway';
import { TwinRegistryUseCase } from '@/features/twin-sync/data/twin-registry.usecase';
import type { ITwinRegistryGateway } from './twin-registry.gateway.interface';
import type { ITwinRegistryUseCase } from './twin-registry.usecase.interface';
import { TWIN_TYPES } from './twin.types';

export const TwinServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ITwinRegistryGateway>(TWIN_TYPES.RegistryGateway).to(TwinRegistryGateway);
  options.bind<ITwinRegistryUseCase>(TWIN_TYPES.RegistryUseCase).to(TwinRegistryUseCase);
});
registerModule(TwinServerModule);
