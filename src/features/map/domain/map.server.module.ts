import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { HaWebSocket } from '@/core/services/home-assistant/ha-server.utils';
import { MapGateway } from '@/features/map/data/map.gateway';
import { MapUseCase } from '@/features/map/data/map.usecase';
import { PersonsGateway } from '@/features/map/data/persons.gateway';
import { ZonesGateway } from '@/features/map/data/zones.gateway';
import type { IMapGateway } from './map.gateway.interface';
import type { IMapUseCase } from './map.usecase.interface';
import { MAP_TYPES } from './map.types';
import type { IPersonsGateway } from './persons.gateway.interface';
import type { IZonesGateway } from './zones.gateway.interface';

export const MapServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind(MAP_TYPES.SocketFactory).toConstantValue(HaWebSocket);
  options.bind<IMapGateway>(MAP_TYPES.MapGateway).to(MapGateway);
  options.bind<IZonesGateway>(MAP_TYPES.ZonesGateway).to(ZonesGateway);
  options.bind<IPersonsGateway>(MAP_TYPES.PersonsGateway).to(PersonsGateway);
  options.bind<IMapUseCase>(MAP_TYPES.MapUseCase).to(MapUseCase);
});
registerModule(MapServerModule);
