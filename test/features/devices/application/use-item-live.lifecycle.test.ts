import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { FakeHistoryRepository } from '@test/features/live/domain/history.repository.fake';
import type { IHistoryRepository } from '@/features/live/domain/history.repository.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({
  onHomeChange: () => () => undefined,
}));
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return {
    useStore: create(() => ({ states: {} })),
    usePoll: create(() => ({ at: 0 })),
  };
});

const PLUG = 'sensor.plug_power';
const NOW = Date.UTC(2025, 0, 2, 12);
let fakes: BrowserFakes;

// Dynamic imports: the module holds the buffers, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  const repo = bindFake<IHistoryRepository>(
    LIVE_TYPES.HistoryRepository,
    new FakeHistoryRepository({
      [PLUG]: { kind: 'num', t: [NOW - 60_000, NOW - 30_000], v: [5, 900] },
    }),
  ) as FakeHistoryRepository;
  return { repo, ...(await import('@/features/devices/application/use-item-live')) };
}

beforeEach(() => {
  fakes = installBrowserFakes();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  fakes.restore();
  resetFakes();
});

const samples = (buf: Record<string, unknown[]>) =>
  Object.values(buf).reduce((n, list) => n + list.length, 0);

describe('plug watts lifecycle', () => {
  it('the last reader to go drops the buffers, a remount fetches again, overlapped mounts keep one set', async () => {
    const { useWatts, retainWatts, trackPlug } = await load();
    let release = () => {};
    await expectInitDestroyCycle({
      fakes,
      opens: false,
      init: () => {
        release = retainWatts();
        trackPlug(PLUG);
      },
      destroy: () => release(),
      large: () => samples(useWatts.getState().buf),
    });
  });

  it('a history that arrives after the last reader went is dropped', async () => {
    const { repo, useWatts, retainWatts, trackPlug } = await load();
    let release = () => {};
    let answer = () => {};
    await expectLateAnswerIgnored({
      fakes,
      init: () => {
        answer = repo.holdNext('fetchHistory');
        release = retainWatts();
        trackPlug(PLUG);
      },
      destroy: () => release(),
      answer: () => answer(),
      large: () => samples(useWatts.getState().buf),
    });
  });
  it('a failed history of an earlier owner does not untrack the plug of the new one', async () => {
    const { repo, useWatts, retainWatts, trackPlug } = await load();
    const settle = repo.holdNext('fetchHistory');
    repo.failNext('fetchHistory');
    const first = retainWatts();
    trackPlug(PLUG); // the first history is held, then fails
    first();
    const second = retainWatts();
    trackPlug(PLUG); // the new owner tracks it again
    settle();
    await vi.advanceTimersByTimeAsync(0);
    const { usePoll, useStore } = await import('@/features/plans/application/plans.store');
    useStore.setState({
      states: { [PLUG]: { state: '7', attributes: { unit_of_measurement: 'W' } } } as never,
    });
    usePoll.setState({ at: 1 });
    const last = useWatts.getState().buf[PLUG]?.at(-1);
    if (last?.w !== 7) throw new Error('the plug is still read at each poll');
    second();
  });
});
