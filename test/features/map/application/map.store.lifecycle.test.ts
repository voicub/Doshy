import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeMapRepository } from '@test/features/map/domain/map.repository.fake';
import { makeZoneRow } from '@test/features/map/domain/map-zones.fixture';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import type { IMapRepository } from '@/features/map/domain/map.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ refreshStates: async () => undefined }) },
}));

async function load() {
  vi.resetModules();
  const repo = bindFake<IMapRepository>(
    MAP_TYPES.MapRepository,
    new FakeMapRepository({ zones: [makeZoneRow()] }),
  ) as FakeMapRepository;
  const { useMapUi } = await import('@/features/map/application/map.store');
  return { repo, useMapUi, actions: () => useMapUi.getState().actions };
}

/** What the screen holds that must be gone once it closes: its selection, edits, notice and the loading flag. */
const screen = (s: {
  sel: unknown;
  work: unknown;
  notice: unknown;
  loading: boolean;
  ready: boolean;
}) => [s.sel, s.work, s.notice, s.loading, s.ready].filter(Boolean).length;

describe('map store lifecycle', () => {
  let fakes: BrowserFakes;
  beforeEach(() => {
    resetFakes();
    fakes = installBrowserFakes();
  });
  afterEach(() => fakes.restore());

  it('releases the screen state on destroy and again on the next init', async () => {
    const { useMapUi, actions } = await load();
    await expectInitDestroyCycle({
      fakes,
      init: () => actions().init(),
      destroy: () => actions().destroy(),
      large: () => screen(useMapUi.getState()),
      opens: false,
    });
  });

  it('writes nothing when the read answers after the screen closed', async () => {
    const { repo, useMapUi, actions } = await load();
    const release = repo.holdNext('readZones');
    await expectLateAnswerIgnored({
      fakes,
      init: () => actions().init(),
      destroy: () => useMapUi.getState().close(),
      answer: release,
      large: () => screen(useMapUi.getState()) + useMapUi.getState().zones.length,
    });
    expect(useMapUi.getState().open).toBe(false);
  });

  it('close ends a read in flight the same way destroy does', async () => {
    const { repo, useMapUi, actions } = await load();
    const release = repo.holdNext('readPersons');
    void actions().init();
    useMapUi.getState().close();
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(useMapUi.getState()).toMatchObject({ ready: false, loading: false, zones: [] });
  });
  it('a write that answers after the screen closed leaves no selection, notice or busy flag behind', async () => {
    const { repo, useMapUi, actions } = await load();
    const release = repo.holdNext('createPerson');
    const adding = actions().addPerson('Bob', []);
    useMapUi.getState().close();
    release();
    await adding;
    await vi.advanceTimersByTimeAsync(0);
    expect(useMapUi.getState()).toMatchObject({ sel: null, notice: null, busy: false, ready: false });
  });
});
