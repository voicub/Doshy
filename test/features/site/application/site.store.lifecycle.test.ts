import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { reset, setSite, type PlanHarnessStore } from './site-plan.harness';
import { makeSiteTree, sitePlanSettings } from '@test/features/site/domain/site-data.fixture';
import { FakeSiteDataClient } from '@test/features/site/domain/site-data.http.repository.fake';
import { FakeSiteExternalClient } from '@test/features/site/domain/site-external.http.repository.fake';
import { FakeSitePhotoClient } from '@test/features/site/domain/site-photo.http.repository.fake';
import type { ISiteDataClient } from '@/features/site/domain/site-data.http.repository.interface';
import type { ISiteExternalClient } from '@/features/site/domain/site-external.http.repository.interface';
import type { ISitePhotoClient } from '@/features/site/domain/site-photo.http.repository.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
// the real quality store reads the screen; the site stores only need the tier and a way to hear it change
vi.mock('@/core/lib/quality.store', () => ({
  useQuality: { getState: () => ({ tier: 'balanced' }), subscribe: () => () => undefined },
}));
vi.mock(
  '@/features/plans/application/plans.store',
  async () => await import('./site-plan.harness'),
);

/** A fresh store on fake clients and a fake plan store with the surroundings (and the satellite photo and trees) switched on. */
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
  bindFake<ISiteExternalClient>(SITE_TYPES.ExternalClient, new FakeSiteExternalClient());
  photo.found = [makeSiteTree()];
  const plans = (await import('@/features/plans/application/plans.store'))
    .useStore as unknown as PlanHarnessStore;
  reset(plans);
  const base = sitePlanSettings();
  setSite(plans, { ...base, layers: { ...base.layers!, satellite: true, trees: true } });
  const { useSiteState } = await import('@/features/site/application/site.store');
  return { data, photo, useSiteState, actions: () => useSiteState.getState().actions };
}

/** What the store holds that is worth releasing: the merged data, the photo, and their status. */
const held = (state: { data?: unknown; photo?: unknown; status: string }): number =>
  (state.data ? 1 : 0) + (state.photo ? 1 : 0) + (state.status === 'off' ? 0 : 1);

describe('site store lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    resetFakes();
    fakes = installBrowserFakes();
  });
  afterEach(() => fakes.restore());

  it('loads on init, releases the surroundings on destroy and keeps one set through init, destroy, init', async () => {
    const { useSiteState, actions } = await load();
    await expectInitDestroyCycle({
      fakes,
      init: () => actions().init(),
      destroy: () => actions().destroy(),
      large: () => held(useSiteState.getState()),
      settle: () => vi.advanceTimersByTimeAsync(1000),
      opens: false,
    });
  });

  it('ignores a data answer that arrives after destroy', async () => {
    const { data, useSiteState, actions } = await load();
    const release = data.holdNext('load');
    await expectLateAnswerIgnored({
      fakes,
      init: () => actions().init(),
      destroy: () => actions().destroy(),
      answer: release,
      large: () => held(useSiteState.getState()),
      settle: () => vi.advanceTimersByTimeAsync(1000),
    });
  });

  it('ignores a tree search that answers after destroy', async () => {
    const { photo, useSiteState, actions } = await load();
    const release = photo.holdNext('detectTrees');
    actions().init();
    await vi.advanceTimersByTimeAsync(1000);
    actions().destroy();
    release();
    await vi.advanceTimersByTimeAsync(1000);
    expect(held(useSiteState.getState())).toBe(0);
  });
});
