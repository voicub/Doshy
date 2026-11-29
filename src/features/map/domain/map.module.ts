import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { MapNavigator } from '@/features/map/application/map-navigator.service';
import { MapHttpRepository } from '@/features/map/data/map.http.repository';
import type { IMapNavigator } from './map-navigator.service.interface';
import type { IMapRepository } from './map.repository.interface';
import { MAP_TYPES } from './map.types';

export const MapModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IMapRepository>(MAP_TYPES.MapRepository).to(MapHttpRepository);
  options.bind<IMapNavigator>(MAP_TYPES.MapNavigator).to(MapNavigator);
});
registerModule(MapModule);
