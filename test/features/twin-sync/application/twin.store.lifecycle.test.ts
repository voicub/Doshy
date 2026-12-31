import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeTwinRegistryClient } from '@test/features/twin-sync/data/twin-registry.http.repository.fake';
import { makeFlat } from '@test/features/twin-sync/twin-small.fixture';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { ITwinRegistryClient } from '@/features/twin-sync/domain/twin-registry.http.repository.interface';
import { TWIN_TYPES } from '@/features/twin-sync/domain/twin.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return {
    useStore: create<{ plan: Plan; states: Record<string, HAState> }>(() => ({
      plan: { walls: [], openings: [], rooms: [], items: [] },
      states: {},
    })),
  };
});

const flat = makeFlat();
let fakes: BrowserFakes;

// Dynamic imports: the store resolves its client at import time, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  (await import('@/core/services/home-assistant/ha-home.utils')).bindHomeScope(
    new FakeHomeScope(null),
  );
  const client = bindFake<FakeTwinRegistryClient>(
    TWIN_TYPES.RegistryClient,
    new FakeTwinRegistryClient(flat.registry),
  ) as FakeTwinRegistryClient & ITwinRegistryClient;
  const plans = await import('@/features/plans/application/plans.store');
  plans.useStore.setState({ plan: flat.plan, states: flat.states });
  return { client, ...(await import('@/features/twin-sync/application/twin.store')) };
}

beforeEach(() => {
  fakes = installBrowserFakes();
});
afterEach(() => {
  fakes.restore();
  resetFakes();
});

describe('twin store lifecycle', () => {
  it('the watch reads the registries, destroy releases them and the report, a remount reads again', async () => {
    const { useTwin, startTwinWatch, destroyTwin } = await load();
    let stop = () => {};
    const large = () => (useTwin.getState().registry || useTwin.getState().report ? 1 : 0);
    await expectInitDestroyCycle({
      fakes,
      opens: false,
      init: async () => {
        stop = startTwinWatch(false);
        await useTwin.getState().load();
      },
      destroy: () => {
        stop();
        destroyTwin();
      },
      large,
    });
  });

  it('a registry answer that arrives after destroy is dropped', async () => {
    const { client, useTwin, startTwinWatch, destroyTwin } = await load();
    let stop = () => {};
    let release = () => {};
    await expectLateAnswerIgnored({
      fakes,
      init: () => {
        release = client.holdNext('fetch');
        stop = startTwinWatch(false);
      },
      destroy: () => {
        stop();
        destroyTwin();
      },
      answer: () => release(),
      large: () => (useTwin.getState().registry || useTwin.getState().report ? 1 : 0),
    });
  });
});
