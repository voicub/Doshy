import { vi } from 'vitest';
import type { ApiError, NetError } from '@/core/services/db/db-http.utils';
import type {
  FakePlansClient,
  SeedPlan,
} from '@test/features/plans/domain/plans.http.repository.fake';

/**
 * Test support for the plan sync engine on `FakePlansClient` (no real data layer): a stand-in browser (localStorage, window, document, location, the
 * polling interval) and a freshly loaded engine per call. The engine reads the browser when its modules load, so everything is imported after
 * `vi.resetModules()` and after the browser is installed; call `vi.useFakeTimers()` before `bootEngine` (the debounce, the retry and the first
 * reconcile are timers). Errors and the fake are loaded through the same fresh module graph so `instanceof` holds.
 */

/** The persist version the tests give the plan store. */
export const FORMAT = 15;
const PLAN_KEY = 'housey-plan';
const META_KEY = 'housey-db-sync';

/** A small valid plan; the marker tells one plan from another. */
export const planOf = (marker: string, walls = 0) => ({
  walls: Array.from({ length: walls }, (_, i) => ({
    id: `w${i}`,
    a: { x: 0, y: i },
    b: { x: 4, y: i },
    style: 'plaster',
  })),
  openings: [],
  rooms: [],
  items: [],
  marker,
});

/** A persisted plan-store value as zustand writes it: the plan first, then the rest of the store. */
export const persisted = (
  marker: string,
  walls = 0,
  rest: Record<string, unknown> = { time: 'dusk' },
) => JSON.stringify({ state: { plan: planOf(marker, walls), ...rest }, version: FORMAT });

/** The marker of the plan inside a persisted value, or undefined. */
export const markerOf = (text: string | null | undefined): unknown =>
  (JSON.parse(text ?? 'null') as { state?: { plan?: { marker?: unknown } } } | null)?.state?.plan
    ?.marker;

type Listener = () => void;

function installBrowser(local: Record<string, string>) {
  const ls = new Map(Object.entries(local));
  const listeners = new Map<string, Listener[]>();
  const polls: Listener[] = [];
  const on = (type: string, fn: Listener) =>
    listeners.set(type, [...(listeners.get(type) ?? []), fn]);
  const reload = vi.fn();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => ls.get(k) ?? null,
      setItem: (k: string, v: string) => void ls.set(k, v),
      removeItem: (k: string) => void ls.delete(k),
    },
    addEventListener: on,
  });
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    hidden: true, // so the poll's own timer never runs under fake timers: it is run by hand (below)
    addEventListener: on,
    removeEventListener: () => undefined,
  });
  vi.stubGlobal('location', { search: '', pathname: '/', hash: '', reload });
  polls.push(() => {
    const page = document as { hidden: boolean };
    const was = page.hidden;
    page.hidden = false;
    listeners.get('visibilitychange')?.forEach((fn) => fn()); // the poll runs when the page is shown: showing it by hand is polling by hand
    page.hidden = was;
  });
  return {
    ls,
    polls,
    reload,
    /** Fires a window or document event the engine listens to ("online", "pagehide"). */
    fire: (type: string) => listeners.get(type)?.forEach((fn) => fn()),
  };
}

export type BootOptions = {
  /** what the server holds for plan 1 (a marker), default "home" */
  server?: string;
  /** what this device holds for the plan store, as a marker; null = nothing. Default: the same as the server, in sync at revision 1 */
  local?: string | null;
  /** more plans on the server, after plan 1 */
  more?: SeedPlan[];
  /** run before the engine starts: queue failures on the client, or let another device change it (`errors` are the module copies the engine uses) */
  before?: (
    client: FakePlansClient,
    errors: { NetError: typeof NetError; ApiError: typeof ApiError },
  ) => void;
  /** do not wait for the first sync to finish (a server that cannot be reached at start) */
  settle?: boolean;
};

export async function bootEngine(opts: BootOptions = {}) {
  vi.resetModules();
  const server = opts.server ?? 'home';
  const local = opts.local === undefined ? server : opts.local;
  const browser = installBrowser({
    ...(local === null ? {} : { [PLAN_KEY]: persisted(local) }),
    [META_KEY]: JSON.stringify({
      rev: local === null ? null : 1,
      planId: 1,
      dirty: [],
      pieces: [],
      stashUp: [],
    }),
  });

  const { FakePlansClient: Fake } =
    await import('@test/features/plans/domain/plans.http.repository.fake');
  const { ApiError, ConflictError, NetError } = await import('@/core/services/db/db-http.utils');
  const { PlanSyncService } = await import('@/features/plans/application/plan-sync.service');
  const { onPlanState } = await import('@/features/plans/domain/plan-state.utils');
  const { SwitchRefused } = await import('@/features/plans/domain/plan-sync.errors');
  const { useSync } = await import('@/core/services/sync-status.store');

  const client = new Fake({
    plans: [{ name: 'Home', plan: planOf(server) }, ...(opts.more ?? [])],
  });
  client.serverSetting('housey-plan.1', { state: { time: 'dusk' }, version: FORMAT }); // the settings part is already on the server: nothing is "moved" at start
  opts.before?.(client, { NetError, ApiError });

  const sync = new PlanSyncService(client, () => undefined);
  let snapshot!: Parameters<Parameters<typeof onPlanState>[0]>[0];
  onPlanState((s) => (snapshot = s));
  let rehydrations = 0;
  const storage = sync.storage(PLAN_KEY, 'plan', FORMAT);
  storage.bind(() => rehydrations++);

  /** Lets the timers due now and the promises they started run. */
  const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
  if (opts.settle !== false) await settle();

  return {
    client,
    sync,
    storage,
    browser,
    ApiError,
    ConflictError,
    NetError,
    SwitchRefused,
    useSync,
    settle,
    state: () => snapshot,
    rehydrations: () => rehydrations,
    /** The plan store changes to this plan (what zustand's persist does on every edit). */
    edit: (marker: string, walls = 0, rest?: Record<string, unknown>) =>
      storage.setItem(PLAN_KEY, persisted(marker, walls, rest)),
    local: () => markerOf(browser.ls.get(PLAN_KEY)),
    meta: () =>
      JSON.parse(browser.ls.get(META_KEY) ?? '{}') as {
        rev: number | null;
        planId: number | null;
        dirty: string[];
      },
  };
}
