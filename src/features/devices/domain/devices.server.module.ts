import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { CameraUseCase } from '@/features/devices/data/camera.usecase';
import { HaAreasGateway } from '@/features/devices/data/ha-areas.gateway';
import { HaAreasUseCase } from '@/features/devices/data/ha-areas.usecase';
import { HaStatesGateway } from '@/features/devices/data/ha-states.gateway';
import { HaStatesUseCase } from '@/features/devices/data/ha-states.usecase';
import { MediaArtworkUseCase } from '@/features/devices/data/media-artwork.usecase';
import type { ICameraUseCase } from './camera.usecase.interface';
import { DEVICES_TYPES } from './devices.types';
import type { IHaAreasGateway } from './ha-areas.gateway.interface';
import type { IHaAreasUseCase } from './ha-areas.usecase.interface';
import type { IHaStatesGateway } from './ha-states.gateway.interface';
import type { IHaStatesUseCase } from './ha-states.usecase.interface';
import type { IMediaArtworkUseCase } from './media-artwork.usecase.interface';

export const DevicesServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHaStatesGateway>(DEVICES_TYPES.StatesGateway).to(HaStatesGateway);
  options.bind<IHaAreasGateway>(DEVICES_TYPES.AreasGateway).to(HaAreasGateway);
  options.bind<IHaStatesUseCase>(DEVICES_TYPES.StatesUseCase).to(HaStatesUseCase);
  options.bind<IHaAreasUseCase>(DEVICES_TYPES.AreasUseCase).to(HaAreasUseCase);
  options.bind<ICameraUseCase>(DEVICES_TYPES.CameraUseCase).to(CameraUseCase);
  options.bind<IMediaArtworkUseCase>(DEVICES_TYPES.MediaArtworkUseCase).to(MediaArtworkUseCase);
});
registerModule(DevicesServerModule);
