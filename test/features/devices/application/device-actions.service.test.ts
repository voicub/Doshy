import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeHaStatesRepository } from '@test/features/devices/data/ha-states.http.repository.fake';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import type { HAState } from '@/features/devices/domain/ha-state.model';

const refreshStates = vi.fn(async () => undefined);
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return {
    useStore: create<{ states: Record<string, HAState>; refreshStates: () => Promise<void> }>(
      () => ({ states: {}, refreshStates: () => refreshStates() }),
    ),
  };
});

import { DeviceActionsService } from '@/features/devices/application/device-actions.service';
import { useStore } from '@/features/plans/application/plans.store';

const call = { domain: 'light', service: 'turn_on', entity_id: 'light.a' };

beforeEach(() => {
  vi.useFakeTimers();
  refreshStates.mockClear();
  useStore.setState({ states: {} });
});
afterEach(() => vi.useRealTimers());

describe('DeviceActionsService.runService', () => {
  it('answers null and refreshes the states 600 ms later', async () => {
    const repo = new FakeHaStatesRepository();
    const out = await new DeviceActionsService(repo).runService(call);
    expect(out).toBeNull();
    expect(repo.callsTo('callService')[0].args).toEqual([call]);
    vi.advanceTimersByTime(599);
    expect(refreshStates).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refreshStates).toHaveBeenCalledTimes(1);
  });

  it('answers a plain sentence (never the raw message) and schedules no refresh when the call is refused', async () => {
    const repo = new FakeHaStatesRepository().failNext(
      'callService',
      new Error('Entity is read only'),
    );
    const out = await new DeviceActionsService(repo).runService(call);
    expect(out).toBe('Home Assistant could not do that.');
    vi.advanceTimersByTime(5000);
    expect(refreshStates).not.toHaveBeenCalled();
  });
});

describe('DeviceActionsService.runService wording', () => {
  it('turns a network failure into a sentence about Home Assistant', async () => {
    const repo = new FakeHaStatesRepository().failNext('callService', new Error('fetch failed'));
    expect(await new DeviceActionsService(repo).runService(call)).toBe(
      'Doshy cannot reach Home Assistant.',
    );
  });
});

describe('DeviceActionsService.patchState', () => {
  it('merges attributes and state into the cached entity and leaves the others alone', () => {
    const a = makeHaState('light.a', 'on', { brightness: 10, friendly_name: 'A' });
    const b = makeHaState('light.b', 'on', { brightness: 50 });
    useStore.setState({ states: { 'light.a': a, 'light.b': b } });
    new DeviceActionsService(new FakeHaStatesRepository()).patchState(
      'light.a',
      { brightness: 200 },
      'off',
    );
    const { states } = useStore.getState();
    expect(states['light.a']).toEqual({
      entity_id: 'light.a',
      state: 'off',
      attributes: { brightness: 200, friendly_name: 'A' },
    });
    expect(states['light.b']).toBe(b);
  });

  it('keeps the state when none is given', () => {
    useStore.setState({ states: { 'light.a': makeHaState('light.a', 'on') } });
    new DeviceActionsService(new FakeHaStatesRepository()).patchState('light.a', { brightness: 1 });
    expect(useStore.getState().states['light.a'].state).toBe('on');
  });

  it('ignores an unknown entity', () => {
    const before = useStore.getState().states;
    new DeviceActionsService(new FakeHaStatesRepository()).patchState(
      'light.nope',
      { brightness: 1 },
      'on',
    );
    expect(useStore.getState().states).toBe(before);
  });
});
