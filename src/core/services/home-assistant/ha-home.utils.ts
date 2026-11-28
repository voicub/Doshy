// What the browser needs to talk to the Home Assistant of the plan on screen (docs/multi-home.md): `haFetch` for every request to /api/ha/*, and the small questions about
// the home on screen. The answers come from the IHomeScope adapter the homes feature binds (src/features/homes/application/home-scope.service.ts); the composition root
// (src/core/di/container.ts) hands it over with `bindHomeScope`. This file never imports the container: stores subscribe with `onHomeChange` while modules are still
// loading, long before any container can answer, so those subscriptions wait here until the adapter is bound. Features keep calling these functions.
import { HOME_HEADER } from './ha.types';
import type { IHomeScope } from './home-scope.service.interface';

export { HOME_HEADER };

type Subscription = { listener: (id: string | null) => void; off?: () => void };

let scope: IHomeScope | null = null;
const subscriptions = new Set<Subscription>();

/**
 * The composition root (and tests) say which adapter answers. Until one is bound, the main home is on screen and nothing waits: what a test or a server render has always seen.
 * Listeners registered earlier move to the new adapter.
 */
export function bindHomeScope(next: IHomeScope | null): void {
  for (const s of subscriptions) {
    s.off?.();
    s.off = next?.onChange(s.listener);
  }
  scope = next;
}

/** The connection id of the home on screen, or null for the main home. */
export const currentHome = (): string | null => scope?.current() ?? null;

/** The request headers for the home on screen: none for the main home. */
export const homeHeaders = (): Record<string, string> => scope?.headers() ?? {};

/** Resolves once the plan on screen has said which home it shows, so the first poll asks the right one (not the main home for a plan that lives elsewhere). */
export const homeKnown = (): Promise<void> => scope?.whenKnown() ?? Promise.resolve();

/** Be told when another home comes on screen (never for a switch between two plans of the same home). Returns the unsubscribe. Safe to call while modules load. */
export function onHomeChange(listener: (id: string | null) => void): () => void {
  const subscription: Subscription = { listener, off: scope?.onChange(listener) };
  subscriptions.add(subscription);
  return () => {
    subscription.off?.();
    subscriptions.delete(subscription);
  };
}

/** A page that names its own home (a mobile dashboard: `MobileDashboard.haConnection`) says so here; from then on the plan on screen no longer decides which home is asked. */
export const pinHome = (id: string | null): void => scope?.pin(id);

/** `fetch` for a /api/ha/* route: the same call with the home of the plan on screen added. Waits (at most a few seconds, once per page load) until the plan on screen has said which home that is. */
export async function haFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await homeKnown();
  const headers = new Headers(init.headers);
  for (const [k, v] of Object.entries(homeHeaders())) headers.set(k, v);
  return fetch(input, { ...init, headers });
}
