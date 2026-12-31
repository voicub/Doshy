// The client's view of the surroundings: fetches the site's data (and, only when the owner turns the satellite layer on, the photo and the trees in it)
// whenever the plan's `site` or Home Assistant's home position says it is needed, and hands the scene one merged `SiteData`. The decisions are pure and tested
// in src/features/site/domain/site-state.utils.ts; this file is the wiring (abort, timers, the zustand store). `actions.init()` starts listening to the plan
// and the graphics tier (src/features/site/application/use-site-session.ts calls it once for the app), `actions.destroy()` stops.
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/site/domain/site.module';
import { useQuality } from '@/core/lib/quality.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { ISiteDataClient } from '@/features/site/domain/site-data.http.repository.interface';
import {
  composeExternal,
  type BuildingStatus,
  type TerrainStatus,
} from '@/features/site/domain/site-external.utils';
import type { ISitePhotoClient } from '@/features/site/domain/site-photo.http.repository.interface';
import type { SitePhoto } from '@/features/site/domain/site-photo.model';
import {
  NO_HOME_MESSAGE,
  composeSiteData,
  dataReason,
  fetchPlan,
  siteTarget,
  targetKey,
  type Have,
} from '@/features/site/domain/site-state.utils';
import { siteOf, type SiteData, type SiteTree } from '@/features/site/domain/site.model';
import { SITE_TYPES } from '@/features/site/domain/site.types';
import {
  cancelExternal,
  externalOutcomes,
  resetExternal,
  startExternal,
} from './site-external.store';

type SiteStatus = 'off' | 'loading' | 'ready' | 'error';

type SiteActions = {
  /** Listen to the plan (its `site`, Home Assistant's states) and the graphics tier, and load what is wanted. Once; a second call does nothing. */
  init: () => void;
  /** Stop listening and cancel what is running. */
  destroy: () => void;
};

type SiteState = {
  status: SiteStatus;
  /** The OpenStreetMap data with the photo's trees merged in (when the trees and satellite layers are both on). Kept on screen while a new radius loads. */
  data?: SiteData;
  /** Only while the satellite layer is on. */
  photo?: SitePhoto;
  center?: { lat: number; lon: number };
  /** Where the ground height came from, and how detailed (the panel says it in words). */
  terrainInfo?: TerrainStatus;
  /** Which building sources are in use and what they gave (counts of buildings with real heights). */
  buildingInfo?: BuildingStatus;
  /** A plain sentence when status is "error". */
  error?: string;
  /** Ask again. `force` skips the server's 30-day cache and loads the photo again (the "refresh" button); without it, only what failed or is missing is fetched. */
  refresh: (force?: boolean) => Promise<void>;
  actions: SiteActions;
};

type Timer = NodeJS.Timeout;
type Job = { key: string; ctrl: AbortController; done: Promise<void> };

const DEBOUNCE_MS = 500; // a radius slider drag fires many changes: one request when it settles

const dataClient = getInjection<ISiteDataClient>(SITE_TYPES.DataClient);
const photoClient = getInjection<ISitePhotoClient>(SITE_TYPES.PhotoClient);

const placeOf = (key: string) => key.split('_r')[0];

// ---- module state: what has been fetched, for which place -----------------------------------------------------------------------------
let raw: { key: string; data: SiteData } | undefined;
let photo: { key: string; photo: SitePhoto; trees?: SiteTree[] } | undefined;
const have: Have = {};
let wantedKey: string | undefined;
let dataJob: Job | undefined;
let photoJob: Job | undefined;
let timer: Timer | undefined;
let published: unknown[] = [];
let finding = false;
let unsubscribes: (() => void)[] = [];
let generation = 0; // init takes a number, destroy moves it on: a tree search that answers after destroy writes nothing

export const useSiteState = create<SiteState>()(() => ({
  status: 'off',
  refresh: (force = false) => {
    have.dataFailedKey = have.photoFailedKey = undefined;
    return run(force);
  },
  actions: { init, destroy },
}));

/** setState that does nothing when nothing changes: Home Assistant is polled every few seconds and the 3D scene must not re-render for it. */
function patch(p: Partial<Omit<SiteState, 'refresh' | 'actions'>>) {
  const cur: Record<string, unknown> = useSiteState.getState();
  if (Object.entries(p).every(([k, v]) => Object.is(cur[k], v))) return;
  useSiteState.setState(p);
}

function init() {
  if (unsubscribes.length) return;
  generation++;
  let lastSite = useStore.getState().plan.site;
  let lastStates = useStore.getState().states;
  const offPlan = useStore.subscribe((s) => {
    if (s.plan.site === lastSite && s.states === lastStates) return;
    lastSite = s.plan.site;
    lastStates = s.states;
    void run();
  });
  // the governor (or the owner) changing the graphics tier changes how dense a ground grid is worth asking for
  let lastTier = useQuality.getState().tier;
  const offTier = useQuality.subscribe((s) => {
    if (s.tier === lastTier) return;
    lastTier = s.tier;
    void run();
  });
  unsubscribes = [offPlan, offTier];
  void run();
}

/** Closing the surroundings' owner (the shell going away) drops the OpenStreetMap data and the satellite canvas: the next init loads them again from the server's cache. */
function destroy() {
  generation++;
  unsubscribes.forEach((off) => off());
  unsubscribes = [];
  cancelAll();
  resetExternal();
  wantedKey = undefined;
  raw = photo = undefined;
  have.dataKey = have.dataFailedKey = have.photoKey = have.photoFailedKey = undefined;
  published = [];
  finding = false;
  if (useSiteState.getState().status !== 'off')
    useSiteState.setState({
      status: 'off',
      data: undefined,
      photo: undefined,
      center: undefined,
      terrainInfo: undefined,
      buildingInfo: undefined,
      error: undefined,
    });
}

function cancelAll() {
  clearTimeout(timer);
  dataJob?.ctrl.abort();
  photoJob?.ctrl.abort();
  dataJob = photoJob = undefined;
  cancelExternal();
}

/** Hand the scene the merged data, but only when one of its inputs actually changed (the polling of Home Assistant must not re-render the 3D scene). */
function publish() {
  const { plan } = useStore.getState();
  const site = siteOf(plan.site);
  const target = siteTarget(site, useStore.getState().states);
  if (!target || !raw || raw.key !== targetKey(target)) return;
  const usePhoto = site.layers.satellite && photo?.key === raw.key ? photo : undefined;
  const failed = site.layers.satellite && have.photoFailedKey === raw.key;
  const ext = externalOutcomes(site, target);
  const inputs = [
    raw.data,
    usePhoto,
    usePhoto?.trees,
    failed,
    site.layers.trees,
    site.layers.satellite,
    ext.terrain,
    ext.overture,
    site.layers.terrain,
    site.layers.buildings,
    site.terrainFrom,
    site.terrainScale,
    site.terrainSmooth,
    site.buildingData,
    site.buildingsFrom,
  ];
  if (
    useSiteState.getState().status === 'ready' &&
    inputs.length === published.length &&
    inputs.every((v, i) => v === published[i])
  )
    return;
  published = inputs;
  const summary = usePhoto
    ? {
        trees: usePhoto.trees ?? [],
        failed: usePhoto.photo.failed,
        credit: usePhoto.photo.credit,
      }
    : null;
  const composed = composeExternal(
    composeSiteData(raw.data, summary, failed, site.layers),
    site,
    ext.terrain,
    ext.overture,
  );
  patch({
    status: 'ready',
    data: composed.data,
    terrainInfo: composed.terrain,
    buildingInfo: composed.buildings,
    photo: usePhoto?.photo,
    center: target.center,
    error: undefined,
  });
}

async function fetchData(key: string, lat: number, lon: number, radius: number, fresh: boolean) {
  const ctrl = new AbortController();
  dataJob?.ctrl.abort();
  const stale = raw && placeOf(raw.key) !== placeOf(key);
  patch({
    status: 'loading',
    error: undefined,
    ...(stale ? { data: undefined, photo: undefined } : {}),
  });
  const done = (async () => {
    try {
      const body = await dataClient.load(lat, lon, radius, fresh, ctrl.signal);
      if (ctrl.signal.aborted) return;
      raw = { key, data: body };
      have.dataKey = key;
      have.dataFailedKey = undefined;
    } catch (e) {
      if (ctrl.signal.aborted) return;
      have.dataFailedKey = key;
      patch({ status: 'error', error: dataReason(e) });
    }
  })();
  dataJob = { key, ctrl, done };
  await done;
  if (dataJob?.ctrl === ctrl) dataJob = undefined;
}

async function loadPhoto(key: string, lat: number, lon: number, radius: number) {
  const ctrl = new AbortController();
  photoJob?.ctrl.abort();
  const done = (async () => {
    try {
      const p = await photoClient.load({ lat, lon }, radius, ctrl.signal);
      if (ctrl.signal.aborted) return;
      photo = { key, photo: p };
      have.photoKey = key;
      have.photoFailedKey = undefined;
    } catch {
      if (ctrl.signal.aborted) return;
      have.photoFailedKey = key;
    }
  })();
  photoJob = { key, ctrl, done };
  await done;
  if (photoJob?.ctrl === ctrl) photoJob = undefined;
  if (!ctrl.signal.aborted) publish();
}

/** Finds the trees in a loaded photo, once, when the trees layer is on. */
async function findTrees() {
  const site = siteOf(useStore.getState().plan.site);
  const p = photo;
  if (!p || p.trees || finding || !site.layers.satellite || !site.layers.trees) return;
  const mine = generation;
  finding = true;
  try {
    p.trees = await photoClient.detectTrees(p.photo);
  } catch {
    p.trees = [];
  } finally {
    if (mine === generation) finding = false;
  }
  if (mine === generation) publish();
}

/** Look at the plan and Home Assistant and start whatever is missing. Resolves when the fetches it started are done. */
async function run(force = false): Promise<void> {
  const { plan, states, haError } = useStore.getState();
  const site = siteOf(plan.site);
  if (!site.enabled) {
    cancelAll();
    wantedKey = undefined;
    published = [];
    if (useSiteState.getState().status !== 'off')
      patch({
        status: 'off',
        data: undefined,
        photo: undefined,
        center: undefined,
        terrainInfo: undefined,
        buildingInfo: undefined,
        error: undefined,
      });
    return;
  }
  const target = siteTarget(site, states);
  if (!target) {
    cancelAll();
    wantedKey = undefined;
    published = [];
    // Home Assistant's states may simply not have arrived yet: wait for them rather than flash an error
    if (site.source === 'home' && Object.keys(states).length === 0 && !haError)
      patch({ status: 'loading', error: undefined, center: undefined });
    else
      patch({
        status: 'error',
        error: NO_HOME_MESSAGE,
        data: undefined,
        photo: undefined,
        center: undefined,
      });
    return;
  }
  if (force) {
    raw = photo = undefined;
    have.dataKey = have.photoKey = undefined;
  }
  const want = fetchPlan(site, states, have);
  const key = want.key as string;
  wantedKey = key;
  const { lat, lon } = target.center;
  startExternal(site, target, force, publish);
  const jobs: Promise<void>[] = [];
  if (want.data && dataJob?.key !== key) {
    clearTimeout(timer);
    if (have.dataKey === undefined || force)
      jobs.push(fetchData(key, lat, lon, target.radius, force));
    else
      timer = setTimeout(
        () =>
          wantedKey === key &&
          void fetchData(key, lat, lon, target.radius, false).then(() => {
            if (wantedKey === key) void run(); // not after destroy (it clears wantedKey)
          }),
        DEBOUNCE_MS,
      );
  }
  await Promise.all(jobs);
  if (wantedKey !== key) return;
  publish();
  // the photo waits for the data of the same place and radius, so dragging the radius slider asks for the photo once, when it settles
  if (want.photo && raw?.key === key && photoJob?.key !== key)
    await loadPhoto(key, lat, lon, target.radius);
  if (wantedKey === key) await findTrees();
}
