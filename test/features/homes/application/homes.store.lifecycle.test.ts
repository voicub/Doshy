import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { HOMES_TYPES } from '@/features/homes/domain/homes.types';
import type { IHomesClient } from '@/features/homes/domain/homes.http.repository.interface';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makeHome } from '@test/features/homes/domain/home.fixture';
import { FakeHomesClient } from '@test/features/homes/domain/homes.http.repository.fake';
import {
  deferred,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/features/plans/application/active-plan.store', async () => {
  const { create } = await import('zustand');
  const useActivePlan = create<{ list: { haConnection: string | null }[] | null }>(() => ({
    list: null,
  }));
  return { useActivePlan, reloadPlans: vi.fn(async () => undefined) };
});

describe('homes store lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    fakes = installBrowserFakes();
  });
  afterEach(() => {
    fakes.restore();
    resetFakes();
  });

  it('ignores a list that arrives after destroy', async () => {
    vi.resetModules();
    const client = bindFake<IHomesClient>(
      HOMES_TYPES.HomesClient,
      new FakeHomesClient([makeHome({ id: 'cabin1', name: 'Cabin' })]),
    ) as FakeHomesClient;
    const { useHomes } = await import('@/features/homes/application/homes.store');
    const held = deferred();
    const list = client.list.bind(client);
    vi.spyOn(client, 'list').mockImplementation(async () => {
      await held.promise;
      return list();
    });
    const { actions } = useHomes.getState();
    await expectLateAnswerIgnored({
      fakes,
      init: () => actions.load(),
      destroy: () => actions.destroy(),
      answer: () => held.resolve(),
      large: () => useHomes.getState().homes.length,
    });
  });
});
