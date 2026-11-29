import { getInjection } from './container';
import { DB_TYPES } from '@/core/services/db/db.types';
import '@/core/services/db/db.module';
import '@/core/services/http/http.module';
import '@/core/services/home-assistant/home-assistant.module';
// What the features plug into the database service (daily tasks, the setting key rule, the Data panel numbers): the service takes them in its
// constructor, so they load with the core and every route has them.
import '@/features/plans/domain/plans-db.module';
import '@/features/mobile/domain/mobile-db.module';
import '@/features/models/domain/models-db.module';

/**
 * Server side composition: the core services every route needs (database, http, Home Assistant, the logger and the home scope from `container.ts`).
 * Import this file, never `container.ts`, from a route handler, a server component or `instrumentation.ts`; it re-exports `getInjection`. A route
 * also imports the `<feature>.server.module` of every feature it resolves a symbol of (SQLite repositories, gateways, use cases): the module registers
 * itself and its own dependencies, so a route compiles and loads only what it uses. Browser code (stores, components) must never import this file:
 * eslint (`arch/imports`) refuses that.
 */
// The database service takes the daily tasks in its constructor: build it now so they are registered before the first connection opens.
getInjection(DB_TYPES.DatabaseService);

export { getInjection };
