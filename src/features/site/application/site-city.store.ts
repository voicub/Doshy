// The client's city model: loads and parses the OBJ the site's settings ask for (a Vectiler run on the server, or a file the owner imported) and hands the scene
// the parsed model. Only runs while the Surroundings are on and the city model is chosen; nothing is requested otherwise. The decisions are pure and tested in
// src/features/site/domain/site-city-state.utils.ts; this file is the wiring (abort, the zustand store), like src/features/site/application/site.store.ts.
// `actions.init()` starts listening to the plan (src/features/site/application/use-site-session.ts calls it once for the app), `actions.destroy()` stops.
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/site/domain/site.module';
import { useStore } from '@/features/plans/application/plans.store';
import type {
  CityLoaded,
  CityPlace,
  CityStats,
} from '@/features/site/domain/site-city-loaded.model';
import { cityReason, cityWant } from '@/features/site/domain/site-city-state.utils';
import type { ISiteCityClient } from '@/features/site/domain/site-city.http.repository.interface';
import type { CityFile } from '@/features/site/domain/site-city.model';
import { siteOf } from '@/features/site/domain/site.model';
import { SITE_TYPES } from '@/features/site/domain/site.types';

type CityStatus = 'off' | 'loading' | 'ready' | 'error';

type CityActions = {
  /** Listen to the plan's `site` and Home Assistant's states, and load the model that is wanted. Once; a second call does nothing. */
  init: () => void;
  /** Stop listening and cancel the load that is running. */
  destroy: () => void;
  /** Check, pack and store an OBJ the owner made elsewhere. Rejects with a sentence to show. */
  importFile: (file: File, place: CityPlace) => Promise<CityFile>;
};

type CityState = {
  status: CityStatus;
  loaded?: CityLoaded;
  stats?: CityStats;
  /** A plain sentence when status is "error". */
  error?: string;
  /** Ask the server again (a Vectiler run skips its cache with `fresh`). */
  refresh: () => Promise<void>;
  actions: CityActions;
};

const client = getInjection<ISiteCityClient>(SITE_TYPES.CityClient);

let loadedKey: string | undefined;
let failedKey: string | undefined;
let job: { key: string; ctrl: AbortController } | undefined;
let unsubscribe: (() => void) | undefined;

export const useCityState = create<CityState>()(() => ({
  status: 'off',
  refresh: () => {
    failedKey = undefined;
    loadedKey = undefined;
    return run(true);
  },
  actions: { init, destroy, importFile: (file, place) => client.importFile(file, place) },
}));

const patch = (p: Partial<Omit<CityState, 'refresh' | 'actions'>>) => useCityState.setState(p);

function init() {
  if (unsubscribe) return;
  let lastSite = useStore.getState().plan.site;
  let lastStates = useStore.getState().states;
  unsubscribe = useStore.subscribe((s) => {
    if (s.plan.site === lastSite && s.states === lastStates) return;
    lastSite = s.plan.site;
    lastStates = s.states;
    void run();
  });
  void run();
}

/** The parsed city model (geometry of a whole district) goes with its owner; the next init loads it again. */
function destroy() {
  unsubscribe?.();
  unsubscribe = undefined;
  job?.ctrl.abort();
  job = undefined;
  loadedKey = failedKey = undefined;
  if (useCityState.getState().status !== 'off')
    patch({ status: 'off', loaded: undefined, stats: undefined, error: undefined });
}

/** Look at the site's settings and load whatever is missing. A failed load is not repeated by itself: changing a setting or Refresh does. */
async function run(fresh = false): Promise<void> {
  const { plan, states } = useStore.getState();
  const want = cityWant(siteOf(plan.site), states);
  if (!want) {
    job?.ctrl.abort();
    job = undefined;
    loadedKey = failedKey = undefined;
    if (useCityState.getState().status !== 'off')
      patch({ status: 'off', loaded: undefined, stats: undefined, error: undefined });
    return;
  }
  if (want.key === loadedKey || want.key === failedKey || job?.key === want.key) return;
  job?.ctrl.abort();
  const ctrl = new AbortController();
  job = { key: want.key, ctrl };
  patch({ status: 'loading', error: undefined });
  try {
    const loaded = { key: want.key, ...(await client.load(want, fresh, ctrl.signal)) };
    if (ctrl.signal.aborted) return;
    loadedKey = want.key;
    patch({ status: 'ready', loaded, stats: undefined, error: undefined });
  } catch (e) {
    if (ctrl.signal.aborted) return;
    failedKey = want.key;
    patch({ status: 'error', error: cityReason(e), loaded: undefined, stats: undefined });
  } finally {
    if (job?.ctrl === ctrl) job = undefined;
  }
}
