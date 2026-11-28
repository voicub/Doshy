import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  poll,
  reset,
  setSite,
  type PlanHarnessStore,
} from '@test/features/site/application/site-plan.harness';
import {
  makeSiteData,
  makeSiteTree,
  sitePlanSettings,
} from '@test/features/site/domain/site-data.fixture';
import {
  makeOvertureAnswer,
  makeTerrainAnswer,
} from '@test/features/site/domain/site-external.fixture';
import { FakeSiteDataClient } from '@test/features/site/domain/site-data.http.repository.fake';
import { FakeSiteExternalClient } from '@test/features/site/domain/site-external.http.repository.fake';
import { FakeSitePhotoClient } from '@test/features/site/domain/site-photo.http.repository.fake';
import type { ISiteDataClient } from '@/features/site/domain/site-data.http.repository.interface';
import type { ISiteExternalClient } from '@/features/site/domain/site-external.http.repository.interface';
import type { ISitePhotoClient } from '@/features/site/domain/site-photo.http.repository.interface';
import { NO_HOME_MESSAGE } from '@/features/site/domain/site-state.utils';
import { SITE_TYPES } from '@/features/site/domain/site.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock(
  '@/features/plans/application/plans.store',
  async () => await import('@test/features/site/application/site-plan.harness'),
);

/** A fresh store on fake clients, listening (`init`) to a fresh plan store. */
async function load() {
  vi.resetModules();
  const data = bindFake<ISiteDataClient>(
    SITE_TYPES.DataClient,
    new FakeSiteDataClient(),
  ) as FakeSiteDataClient;
  const photo = bindFake<ISitePhotoClient>(
    SITE_TYPES.PhotoClient,
    new FakeSitePhotoClient(),
  ) as FakeSitePhotoClient;
  const external = bindFake<ISiteExternalClient>(
    SITE_TYPES.ExternalClient,
    new FakeSiteExternalClient(),
  ) as FakeSiteExternalClient;
  const plans = (await import('@/features/plans/application/plans.store'))
    .useStore as unknown as PlanHarnessStore;
  reset(plans);
  const { useSiteState } = await import('@/features/site/application/site.store');
  return {
    data,
    photo,
    external,
    plans,
    useSiteState,
    state: () => useSiteState.getState(),
    actions: () => useSiteState.getState().actions,
  };
}

/** Lets every promise chain and zero-delay timer that is ready run, with the clock faked. */
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('site store', () => {
  beforeEach(() => {
    resetFakes();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays off and asks for nothing while the surroundings are switched off', async () => {
    const { data, plans, state, actions } = await load();
    setSite(plans, sitePlanSettings({ enabled: false }));
    actions().init();
    await flush();
    expect(state().status).toBe('off');
    expect(data.callsTo('load')).toHaveLength(0);
  });

  it('loads, then shows the data of the place it was asked for', async () => {
    const { data, plans, state, actions } = await load();
    const release = data.holdNext('load');
    setSite(plans, sitePlanSettings());
    actions().init();
    await flush();
    expect(state().status).toBe('loading');
    release();
    await flush();
    expect(state()).toMatchObject({
      status: 'ready',
      center: { lat: 48.1, lon: 11.5 },
      error: undefined,
    });
    expect(state().data?.buildings).toHaveLength(1);
    expect(data.callsTo('load')[0].args.slice(0, 4)).toEqual([48.1, 11.5, 250, false]);
  });

  it('merges the detailed ground into the data when it is wanted', async () => {
    const { external, plans, state, actions } = await load();
    setSite(plans, sitePlanSettings({ terrainFrom: 'high', buildingData: 'overture' }));
    external.terrainOutcome = { state: 'ok', value: makeTerrainAnswer() };
    external.overtureOutcome = { state: 'ok', value: makeOvertureAnswer() };
    actions().init();
    await flush();
    expect(state().terrainInfo?.state).toBe('high');
    expect(state().data?.terrain?.src).toBe('aws');
    expect(state().buildingInfo?.state).toBe('ready');
  });

  it('shows a plain sentence when the server fails and does not try again by itself', async () => {
    const { data, plans, state, actions } = await load();
    data.failNext('load', new Error('OpenStreetMap is busy, try again later.'));
    setSite(plans, sitePlanSettings());
    actions().init();
    await flush();
    expect(state()).toMatchObject({
      status: 'error',
      error: 'OpenStreetMap is busy, try again later.',
    });
    poll(plans);
    poll(plans);
    await flush();
    await vi.advanceTimersByTimeAsync(5000);
    expect(data.callsTo('load')).toHaveLength(1);
    expect(state().status).toBe('error');
  });

  it('turns a timeout and an unreachable server into plain words', async () => {
    const a = await load();
    a.data.failNext('load', new DOMException('too slow', 'TimeoutError'));
    setSite(a.plans, sitePlanSettings());
    a.actions().init();
    await flush();
    expect(a.state().error).toBe('Loading the surroundings took too long. Try again in a minute.');
    const b = await load();
    b.data.failNext('load', new TypeError('Failed to fetch'));
    setSite(b.plans, sitePlanSettings());
    b.actions().init();
    await flush();
    expect(b.state().error).toBe('The dashboard server could not be reached.');
  });

  it('asks again on refresh, and only a forced refresh skips the server cache', async () => {
    const { data, plans, state, actions } = await load();
    data.failNext('load', new Error('offline'));
    setSite(plans, sitePlanSettings());
    actions().init();
    await flush();
    await state().refresh();
    expect(state().status).toBe('ready');
    expect(data.callsTo('load').map((c) => c.args[3])).toEqual([false, false]);
    await state().refresh(true);
    expect(data.callsTo('load').map((c) => c.args[3])).toEqual([false, false, true]);
  });

  it('keeps the same data object while Home Assistant is polled, so the scene is not rebuilt', async () => {
    const { data, plans, state, actions } = await load();
    setSite(plans, sitePlanSettings());
    actions().init();
    await flush();
    const shown = state().data;
    const writes = vi.fn();
    const stop = (await import('@/features/site/application/site.store')).useSiteState.subscribe(
      writes,
    );
    poll(plans);
    poll(plans);
    await flush();
    stop();
    expect(state().data).toBe(shown);
    expect(writes).not.toHaveBeenCalled();
    expect(data.callsTo('load')).toHaveLength(1);
  });

  it('loads the satellite photo and the trees in it only while that layer is on', async () => {
    const { photo, plans, state, actions } = await load();
    photo.found = [makeSiteTree({ x: 60, y: 60, source: 'photo' })];
    setSite(plans, sitePlanSettings());
    actions().init();
    await flush();
    expect(photo.callsTo('load')).toHaveLength(0);
    expect(state().photo).toBeUndefined();
    setSite(
      plans,
      sitePlanSettings({ layers: { ...sitePlanSettings().layers!, satellite: true } }),
    );
    await flush();
    expect(photo.callsTo('load')).toHaveLength(1);
    expect(photo.callsTo('detectTrees')).toHaveLength(1);
    expect(state().photo?.credit).toBe('Imagery: Test provider');
    expect(state().data?.attribution).toContain('Imagery: Test provider');
    expect(state().data?.trees.some((t) => t.source === 'photo')).toBe(true);
    setSite(plans, sitePlanSettings());
    await flush();
    expect(state().photo).toBeUndefined();
    expect(state().data?.trees.some((t) => t.source === 'photo')).toBe(false);
  });

  it('notes the missing photo on the data when the satellite pictures cannot be loaded', async () => {
    const { photo, plans, state, actions } = await load();
    photo.failNext('load', new Error('no tiles'));
    setSite(
      plans,
      sitePlanSettings({ layers: { ...sitePlanSettings().layers!, satellite: true } }),
    );
    actions().init();
    await flush();
    expect(state().status).toBe('ready');
    expect(state().data?.notes.some((n) => n.includes('satellite photo could not be loaded'))).toBe(
      true,
    );
  });

  it('waits for the radius slider to settle before asking again for a new radius', async () => {
    const { data, plans, state, actions } = await load();
    setSite(plans, sitePlanSettings({ radius: 250 }));
    actions().init();
    await flush();
    setSite(plans, sitePlanSettings({ radius: 300 }));
    await vi.advanceTimersByTimeAsync(300);
    setSite(plans, sitePlanSettings({ radius: 350 }));
    await vi.advanceTimersByTimeAsync(499);
    expect(data.callsTo('load')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    await flush();
    expect(data.callsTo('load')).toHaveLength(2);
    expect(data.callsTo('load')[1].args[2]).toBe(350);
    expect(state().status).toBe('ready');
  });

  it('drops the old place at once when the point moves', async () => {
    const { data, plans, state, actions } = await load();
    setSite(plans, sitePlanSettings());
    actions().init();
    await flush();
    const release = data.holdNext('load');
    data.answer = makeSiteData({ center: { lat: 49, lon: 12 } });
    setSite(plans, sitePlanSettings({ lat: 49, lon: 12 }));
    await vi.advanceTimersByTimeAsync(500);
    expect(state()).toMatchObject({ status: 'loading', data: undefined });
    release();
    await flush();
    expect(state()).toMatchObject({ status: 'ready', center: { lat: 49, lon: 12 } });
  });

  it('switches off and forgets the data, and ignores an answer that arrives later', async () => {
    const { data, plans, state, actions } = await load();
    const release = data.holdNext('load');
    setSite(plans, sitePlanSettings());
    actions().init();
    await flush();
    setSite(plans, sitePlanSettings({ enabled: false }));
    await flush();
    release();
    await flush();
    expect(state()).toMatchObject({ status: 'off', data: undefined });
  });

  it('says where Home Assistant has not told the home position, once its states are in', async () => {
    const { plans, state, actions } = await load();
    setSite(plans, sitePlanSettings({ source: 'home', lat: undefined, lon: undefined }));
    actions().init();
    await flush();
    expect(state()).toMatchObject({ status: 'loading' }); // the states may simply not have arrived yet
    plans.setState({ states: { 'sun.sun': {} } });
    setSite(
      plans,
      sitePlanSettings({ source: 'home', lat: undefined, lon: undefined, radius: 260 }),
    );
    await flush();
    expect(state()).toMatchObject({ status: 'error', error: NO_HOME_MESSAGE });
  });

  it('stops listening to the plan after destroy and starts once however often init is called', async () => {
    const { data, plans, actions } = await load();
    actions().init();
    actions().init();
    setSite(plans, sitePlanSettings());
    await flush();
    expect(data.callsTo('load')).toHaveLength(1);
    actions().destroy();
    setSite(plans, sitePlanSettings({ lat: 10, lon: 10 }));
    await flush();
    expect(data.callsTo('load')).toHaveLength(1);
  });
});
