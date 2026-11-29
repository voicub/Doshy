import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { ScenesHttpRepository } from '@/features/scenes/data/scenes.http.repository';
import type { IScenesClient } from './scenes.http.repository.interface';
import { SCENES_TYPES } from './scenes.types';

export const ScenesModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IScenesClient>(SCENES_TYPES.Client).to(ScenesHttpRepository);
});
registerModule(ScenesModule);
