import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { TwinRegistryHttpRepository } from '@/features/twin-sync/data/twin-registry.http.repository';
import type { ITwinRegistryClient } from './twin-registry.http.repository.interface';
import { TWIN_TYPES } from './twin.types';

export const TwinModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ITwinRegistryClient>(TWIN_TYPES.RegistryClient).to(TwinRegistryHttpRepository);
});
registerModule(TwinModule);
