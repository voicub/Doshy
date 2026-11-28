import 'reflect-metadata';
import { Container } from 'inversify';
import { LoggerModule } from '@/core/services/logger/logger.module';

/**
 * The composition root. One container, singleton scope. This file is what the BROWSER gets: only modules that are safe to bundle
 * for it (HTTP clients, stores' dependencies). Server only modules (SQLite repositories, Home Assistant gateways, use cases) are
 * loaded into the same container by `container.server.ts`, which only routes, pages and `instrumentation.ts` import.
 * Resolve with `getInjection<T>(SYMBOL)`; each feature exposes its symbols in `<feature>/domain/<feature>.types.ts`.
 */
const ApplicationContainer = new Container({ defaultScope: 'Singleton' });

const initializeContainer = () => {
  ApplicationContainer.load(LoggerModule);
  // Feature modules (browser side) are loaded here, one line each, when a feature is migrated.
};
initializeContainer();

export const getInjection = <T>(symbol: symbol) => ApplicationContainer.get<T>(symbol);
export { ApplicationContainer };
