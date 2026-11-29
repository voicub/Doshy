import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/devices/domain/devices.server.module';
import { HaScenesGateway } from '@/features/scenes/data/ha-scenes.gateway';
import { ScenesRunUseCase } from '@/features/scenes/data/scenes-run.usecase';
import type { IScenesGateway } from './scenes.gateway.interface';
import { SCENES_TYPES } from './scenes.types';
import type { IScenesRunUseCase } from './scenes-run.usecase.interface';

export const ScenesServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IScenesGateway>(SCENES_TYPES.Gateway).to(HaScenesGateway);
  options.bind<IScenesRunUseCase>(SCENES_TYPES.RunUseCase).to(ScenesRunUseCase);
});
registerModule(ScenesServerModule);
