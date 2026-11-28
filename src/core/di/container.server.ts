import { ApplicationContainer, getInjection } from '@/core/di/container';
import { registerDailyTask } from '@/core/services/db/connection.utils';
import { purgeDashboards } from '@/lib/db/dashboards';
import { DBModule } from '@/core/services/db/db.module';
import { DB_TYPES } from '@/core/services/db/db.types';
import { HomeAssistantModule } from '@/core/services/home-assistant/home-assistant.module';
import { HttpModule } from '@/core/services/http/http.module';
import { MapServerModule } from '@/features/map/domain/map.server.module';
import { MobileServerModule } from '@/features/mobile/domain/mobile.server.module';
import { WeatherServerModule } from '@/features/weather/domain/weather.server.module';

/**
 * Server side composition: everything that needs node (SQLite, fs, Home Assistant, secrets). Import this file, never `container.ts`,
 * from a route handler, a server component or `instrumentation.ts`; it loads the server modules into the shared container once and
 * re-exports `getInjection`. Browser code (stores, components) must never import it: eslint (`arch/imports`) refuses that.
 */
const initializeServerContainer = () => {
  ApplicationContainer.load(DBModule);
  ApplicationContainer.load(HttpModule);
  ApplicationContainer.load(HomeAssistantModule);
  // Legacy: these tables belong to features that are not migrated yet. A migrated feature binds its own IDatabaseTask instead.
  registerDailyTask('dashboards', purgeDashboards);
  // Feature server modules (`<feature>.server.module.ts`) are loaded here when a feature is migrated.
  ApplicationContainer.load(WeatherServerModule);
  ApplicationContainer.load(MapServerModule);
  ApplicationContainer.load(MobileServerModule);
  // The database service takes the daily tasks of the features in its constructor: build it now so they are registered before the first connection opens.
  ApplicationContainer.get(DB_TYPES.DatabaseService);
};
initializeServerContainer();

export { getInjection };
