import { afterEach, beforeEach, describe, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import {
  expectInitDestroyCycle,
  expectLateAnswerIgnored,
  installBrowserFakes,
  type BrowserFakes,
} from '@test/core/lifecycle/store-lifecycle.harness';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import { FakeReplayHistoryRepository } from '@test/features/replay/domain/replay-history.repository.fake';
import { FakeReplayState } from '@test/features/replay/domain/replay-state.service.fake';
import { makeTimeline } from '@test/features/replay/domain/timeline.fixture';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { REPLAY_TYPES } from '@/features/replay/domain/replay.types';
import type { IReplayHistoryRepository } from '@/features/replay/domain/replay-history.repository.interface';
import type { IReplayState } from '@/features/replay/domain/replay-state.service.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
const quality = vi.hoisted(() => ({ tier: 'high' }));
vi.mock('@/core/lib/quality.store', () => ({ useQuality: { getState: () => quality } }));
const refreshStates = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return {
    useStore: create<{
      plan: Plan;
      states: Record<string, HAState>;
      refreshStates: () => Promise<void>;
    }>()(() => ({ plan: {} as Plan, states: {}, refreshStates })),
  };
});
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({
  onHomeChange: () => () => undefined,
}));

const LIVE: Record<string, HAState> = {
  'light.lamp': { entity_id: 'light.lamp', state: 'on', attributes: { friendly_name: 'Lamp' } },
  'sun.sun': { entity_id: 'sun.sun', state: 'above_horizon', attributes: {} },
};

// Dynamic imports below: the store resolves its fakes at import time, so each test loads a fresh copy after vi.resetModules().
async function load() {
  vi.resetModules();
  const repo = bindFake<IReplayHistoryRepository>(
    REPLAY_TYPES.HistoryRepository,
    new FakeReplayHistoryRepository(makeTimeline()),
  ) as FakeReplayHistoryRepository;
  bindFake<IReplayState>(REPLAY_TYPES.State, new FakeReplayState());
  const { useStore } = await import('@/features/plans/application/plans.store');
  useStore.setState({
    plan: makePlan({ items: [makeItem({ entity: 'light.lamp' })] }),
    states: LIVE,
  });
  const { useReplay } = await import('@/features/replay/application/replay.store');
  return { repo, replay: useReplay };
}

let fakes: BrowserFakes;
beforeEach(() => {
  resetFakes();
  fakes = installBrowserFakes();
});
afterEach(() => fakes.restore());

describe('replay lifecycle', () => {
  it('close() stops playback and releases the timeline, init, destroy, init keeps one timer', async () => {
    const { replay } = await load();
    await expectInitDestroyCycle({
      fakes,
      init: async () => {
        replay.getState().show();
        await vi.advanceTimersByTimeAsync(0);
        replay.getState().play();
      },
      destroy: () => replay.getState().close(),
      large: () => (replay.getState().timeline ? 1 : 0),
    });
  });

  it('a history that arrives after close() is dropped', async () => {
    const { replay, repo } = await load();
    let release = () => {};
    await expectLateAnswerIgnored({
      fakes,
      init: () => {
        release = repo.holdNext('load');
        replay.getState().show();
      },
      destroy: () => replay.getState().close(),
      answer: () => release(),
      large: () => (replay.getState().timeline ? 1 : 0),
    });
  });
});
