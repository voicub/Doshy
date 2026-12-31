import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { reset, setSite, type PlanHarnessStore } from './site-plan.harness';
import { sitePlanSettings } from '@test/features/site/domain/site-data.fixture';
import { FakeSiteCityClient } from '@test/features/site/domain/site-city.http.repository.fake';
import type { ISiteCityClient } from '@/features/site/domain/site-city.http.repository.interface';
import { SITE_TYPES } from '@/features/site/domain/site.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock(
  '@/features/plans/application/plans.store',
  async () => await import('./site-plan.harness'),
);

/** A fresh store on a fake client, with the Vectiler city model chosen in the plan. */
async function load() {
  vi.resetModules();
  const client = bindFake<ISiteCityClient>(
    SITE_TYPES.CityClient,
    new FakeSiteCityClient(),
  ) as FakeSiteCityClient;
  const plans = (await import('@/features/plans/application/plans.store'))
    .useStore as unknown as PlanHarnessStore;
  reset(plans);
  setSite(
    plans,
    sitePlanSettings({ buildingsFrom: 'city', city: { tiles: 3, terrain: false, roads: true } }),
  );
  const { useCityState } = await import('@/features/site/application/site-city.store');
  return { client, useCityState, actions: () => useCityState.getState().actions };
}

/** The parsed model and the status that goes with it: 0 when nothing is held. */
const held = (s: { loaded?: unknown; status: string }): number =>
  (s.loaded ? 1 : 0) + (s.status === 'off' ? 0 : 1);

describe('city store lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    resetFakes();
    fakes = installBrowserFakes();
  });
  afterEach(() => fakes.restore());

  it('drops the parsed city model on destroy and loads it again on the next init', async () => {
    const { useCityState, actions } = await load();
    await expectInitDestroyCycle({
      fakes,
      init: () => actions().init(),
      destroy: () => actions().destroy(),
      large: () => held(useCityState.getState()),
      opens: false,
    });
    actions().init();
    await vi.advanceTimersByTimeAsync(0);
    expect(useCityState.getState().status).toBe('ready');
    actions().destroy();
    expect(useCityState.getState()).toMatchObject({ status: 'off', loaded: undefined });
  });

  it('ignores a model that arrives after destroy', async () => {
    const { client, useCityState, actions } = await load();
    const release = client.holdNext('load');
    await expectLateAnswerIgnored({
      fakes,
      init: () => actions().init(),
      destroy: () => actions().destroy(),
      answer: release,
      large: () => held(useCityState.getState()),
    });
    expect(client.callsTo('load')).toHaveLength(1);
  });
});
