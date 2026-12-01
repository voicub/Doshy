import 'reflect-metadata';
import { Container, type ContainerModule } from 'inversify';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeScope } from '@/core/services/home-assistant/home-scope.service.interface';
import { LoggerModule } from '@/core/services/logger/logger.module';
import { HomesModule } from '@/features/homes/domain/homes.module';

/**
 * The composition root. One container, singleton scope, composed LAZILY: this file binds only what every page needs (the logger and the home
 * scope that core code asks for). A feature's module (`<feature>.module.ts` for the browser, `<feature>.server.module.ts` for the server) calls
 * `registerModule` when it is evaluated, and the container loads it when something is first resolved. So a file that calls `getInjection` for a
 * feature's symbol imports that feature's module (a side-effect import, listed before anything that resolves at import time), and a route or a
 * page only ever evaluates the modules it imports: it never drags in the rest of the application. `docs/architecture.md` has the rules and
 * `scripts/arch/check-di.mjs` enforces the imports.
 * The browser must never bundle `node:sqlite`: only `container.server.ts` (routes, server pages, `instrumentation.ts`) registers the server modules.
 */
const ApplicationContainer = new Container({ defaultScope: 'Singleton' });
const pending: ContainerModule[] = [];
const loadedBySignature = new Map<string, ContainerModule>();

/** Queues a module; it is loaded on the next `getInjection`, once every import of the file that registered it has finished evaluating. */
export function registerModule(...modules: ContainerModule[]): void {
  for (const m of modules) if (!pending.includes(m)) pending.push(m);
}

/**
 * What a module binds, as text ("Symbol(Name)=>ClassName" per binding), found by running its load callback against a recorder that touches no
 * container. Two module objects with the same signature are the same module evaluated twice. Null when the module does something the recorder
 * cannot follow; it is then simply loaded.
 */
function signatureOf(m: ContainerModule): string | null {
  const entries: string[] = [];
  const builder = (id: unknown): unknown => {
    const entry = { id: String(id), to: '' };
    entries.push(entry.id);
    const at = entries.length - 1;
    const chain: object = new Proxy(() => chain, {
      get: (_t, prop) => {
        if (prop === 'to' || prop === 'toService' || prop === 'toConstantValue') {
          return (target: unknown) => {
            entries[at] =
              `${entry.id}=>${typeof target === 'function' ? target.name : String(target)}`;
            return chain;
          };
        }
        if (prop === 'toDynamicValue' || prop === 'toFactory' || prop === 'toSelf') {
          return () => {
            entries[at] = `${entry.id}=>${String(prop)}`;
            return chain;
          };
        }
        return () => chain;
      },
    });
    return chain;
  };
  try {
    const options = new Proxy(
      { bind: builder },
      { get: (t, p) => (p in t ? t[p as 'bind'] : () => undefined) },
    );
    m.load(options as never);
  } catch {
    return null;
  }
  return entries.length ? entries.join('|') : null;
}

/**
 * Loads the queued modules. One that fails stays queued (its classes may still be mid-import when a cycle resolves early), the error surfaces on resolve.
 * A module file evaluated AGAIN (hot reload in `next dev`) makes a new module object for the bindings an earlier one already put in the container: the
 * earlier one is taken out first, or every resolve of those symbols would fail with "Ambiguous bindings".
 */
function loadPending(): void {
  for (let m = pending.shift(); m; m = pending.shift()) {
    try {
      const signature = signatureOf(m);
      const earlier = signature ? loadedBySignature.get(signature) : undefined;
      if (earlier && earlier !== m) ApplicationContainer.unloadSync(earlier);
      ApplicationContainer.loadSync(m);
      if (signature) loadedBySignature.set(signature, m);
    } catch (error) {
      pending.unshift(m);
      throw error;
    }
  }
}

ApplicationContainer.loadSync(LoggerModule);
ApplicationContainer.loadSync(HomesModule);
// ha-home.utils (haFetch, currentHome, ...) cannot import this file: stores call it while modules load. Hand it the adapter the homes module bound.
bindHomeScope(ApplicationContainer.get<IHomeScope>(HA_TYPES.HomeScope));

export const getInjection = <T>(symbol: symbol): T => {
  loadPending();
  return ApplicationContainer.get<T>(symbol);
};
export { ApplicationContainer };
