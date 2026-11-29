import 'reflect-metadata';
import { Container } from 'inversify';
import { AppliancesModule } from '@/features/appliances/domain/appliances.module';
import { AutomationsModule } from '@/features/automations/domain/automations.module';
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
import { AnomalyModule } from '@/features/anomaly/domain/anomaly.module';
import { LiveModule } from '@/features/live/domain/live.module';
import { ReplayModule } from '@/features/replay/domain/replay.module';
import { AssistModule } from '@/features/assist/domain/assist.module';
import { MapModule } from '@/features/map/domain/map.module';
import { MobileModule } from '@/features/mobile/domain/mobile.module';
import { ModelsModule } from '@/features/models/domain/models.module';
import { Scene3dModule } from '@/features/scene3d/domain/scene3d.module';
import { SiteModule } from '@/features/site/domain/site.module';
import { PlansModule } from '@/features/plans/domain/plans.module';
import { PolyHavenModule } from '@/features/polyhaven/domain/polyhaven.module';
import { SkyModule } from '@/features/sky/domain/sky.module';
import { TraceModule } from '@/features/trace/domain/trace.module';
import { UtilitiesModule } from '@/features/utilities/domain/utilities.module';
import { AdvisorModule } from '@/features/advisor/domain/advisor.module';
import { CalendarModule } from '@/features/calendar/domain/calendar.module';
import { WeatherModule } from '@/features/weather/domain/weather.module';
import { EnergyModule } from '@/features/energy/domain/energy.module';
import { AlertsModule } from '@/features/alerts/domain/alerts.module';
import { ScenesModule } from '@/features/scenes/domain/scenes.module';
import { RoutinesModule } from '@/features/routines/domain/routines.module';
import { MaintenanceModule } from '@/features/maintenance/domain/maintenance.module';
import { GuestsModule } from '@/features/guests/domain/guests.module';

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
  ApplicationContainer.load(CalendarModule);
  ApplicationContainer.load(WeatherModule);
  ApplicationContainer.load(AdvisorModule);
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
  ApplicationContainer.load(UtilitiesModule);
  ApplicationContainer.load(LiveModule);
  ApplicationContainer.load(ReplayModule);
  ApplicationContainer.load(EnergyModule);
  ApplicationContainer.load(AnomalyModule);
  ApplicationContainer.load(AlertsModule);
  ApplicationContainer.load(ScenesModule);
  ApplicationContainer.load(AutomationsModule);
  ApplicationContainer.load(AssistModule);
  ApplicationContainer.load(AppliancesModule);
  // Feature modules (browser side) are loaded here, one line each, when a feature is migrated.
  ApplicationContainer.load(RoutinesModule);
  ApplicationContainer.load(MaintenanceModule);
  ApplicationContainer.load(GuestsModule);
};
initializeContainer();

export const getInjection = <T>(symbol: symbol) => ApplicationContainer.get<T>(symbol);
export { ApplicationContainer };
