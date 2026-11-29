import 'reflect-metadata';
import { Container } from 'inversify';
import { CarsModule } from '@/features/cars/domain/cars.module';
import { CatalogModule } from '@/features/catalog/domain/catalog.module';
import { DevicesModule } from '@/features/devices/domain/devices.module';
import { FloorPhotoModule } from '@/features/floor-photo/domain/floor-photo.module';
import { HomesModule } from '@/features/homes/domain/homes.module';
import { MdiIconsModule } from '@/features/mdi-icons/domain/mdi-icons.module';
import { OfflineModule } from '@/features/offline/domain/offline.module';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeScope } from '@/core/services/home-assistant/home-scope.service.interface';
import { LoggerModule } from '@/core/services/logger/logger.module';
import { MapModule } from '@/features/map/domain/map.module';
import { MobileModule } from '@/features/mobile/domain/mobile.module';
import { ModelsModule } from '@/features/models/domain/models.module';
import { Scene3dModule } from '@/features/scene3d/domain/scene3d.module';
import { SiteModule } from '@/features/site/domain/site.module';
import { PlansModule } from '@/features/plans/domain/plans.module';
import { PolyHavenModule } from '@/features/polyhaven/domain/polyhaven.module';
import { SkyModule } from '@/features/sky/domain/sky.module';
import { TraceModule } from '@/features/trace/domain/trace.module';
import { WeatherModule } from '@/features/weather/domain/weather.module';

/**
 * The composition root. One container, singleton scope. This file is what the BROWSER gets: only modules that are safe to bundle
 * for it (HTTP clients, stores' dependencies). Server only modules (SQLite repositories, Home Assistant gateways, use cases) are
 * loaded into the same container by `container.server.ts`, which only routes, pages and `instrumentation.ts` import.
 * Resolve with `getInjection<T>(SYMBOL)`; each feature exposes its symbols in `<feature>/domain/<feature>.types.ts`.
 */
const ApplicationContainer = new Container({ defaultScope: 'Singleton' });

const initializeContainer = () => {
  ApplicationContainer.load(LoggerModule);
  ApplicationContainer.load(HomesModule);
  // ha-home.utils (haFetch, currentHome, ...) cannot import this file: stores call it while modules load. Hand it the adapter the homes module bound.
  bindHomeScope(ApplicationContainer.get<IHomeScope>(HA_TYPES.HomeScope));
  ApplicationContainer.load(MdiIconsModule);
  ApplicationContainer.load(OfflineModule);
  ApplicationContainer.load(WeatherModule);
  ApplicationContainer.load(MapModule);
  ApplicationContainer.load(MobileModule);
  ApplicationContainer.load(PlansModule);
  ApplicationContainer.load(DevicesModule);
  ApplicationContainer.load(CatalogModule);
  ApplicationContainer.load(ModelsModule);
  ApplicationContainer.load(PolyHavenModule);
  ApplicationContainer.load(SiteModule);
  ApplicationContainer.load(CarsModule);
  ApplicationContainer.load(SkyModule);
  ApplicationContainer.load(FloorPhotoModule);
  ApplicationContainer.load(Scene3dModule);
  ApplicationContainer.load(TraceModule);
  // Feature modules (browser side) are loaded here, one line each, when a feature is migrated.
};
initializeContainer();

export const getInjection = <T>(symbol: symbol) => ApplicationContainer.get<T>(symbol);
export { ApplicationContainer };
