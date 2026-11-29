/**
 * Stand-in for `@/core/di/container` (and `@/core/di/container.server`) in tests of stores, use cases and anything else that
 * resolves its dependencies with `getInjection(SYMBOL)`. Bind the fakes first, then import the module under test (stores
 * resolve at import time):
 *
 *   vi.mock('@/core/di/container', async () => (await import('@test/core/di/container.fake')).containerModule);
 *
 *   async function load() {
 *     vi.resetModules(); // a fresh store per test
 *     const repo = bindFake<IMobileDashboardsRepository>(MOBILE_TYPES.DashboardsRepository, new FakeMobileDashboardsRepository());
 *     return { repo, ...(await import('@/features/mobile/application/mobile-dashboards.store')) };
 *   }
 *
 * The registry lives on `globalThis` so `vi.resetModules()` (which reloads this file for the mock) does not lose the
 * bindings made through the statically imported copy.
 */
type Registry = Map<unknown, unknown>;
const holder = globalThis as typeof globalThis & { __diFakes?: Registry };
const registry: Registry = (holder.__diFakes ??= new Map());

/** Binds an implementation (normally an in-memory fake) to a DI symbol and returns it. */
export function bindFake<T>(token: symbol, implementation: T): T {
  registry.set(token, implementation);
  return implementation;
}

/** Forgets every binding. Call it in `afterEach` when a test file binds different fakes per test. */
export function resetFakes(): void {
  registry.clear();
}

export const containerModule = {
  /** Modules register themselves when evaluated; with the fake container nothing is loaded, the tests bind fakes instead. */
  registerModule(): void {},
  getInjection<T>(token: unknown): T {
    if (!registry.has(token))
      throw new Error(`No fake bound for ${String(token)}; call bindFake first`);
    return registry.get(token) as T;
  },
};
