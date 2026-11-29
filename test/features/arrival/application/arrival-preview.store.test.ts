import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArrivalStep } from '@/features/arrival/domain/arrival.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';
import { useArrivalPreview } from '@/features/arrival/application/arrival-preview.store';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const light = (state: string): HAState => ({ entity_id: 'light.hall', state, attributes: {} });
const steps: ArrivalStep[] = [
  { entity: 'light.hall', on: true, delayMs: 0 },
  { entity: 'light.hall', on: false, delayMs: 1000 },
];
const reduceMotion = (reduce: boolean) =>
  vi.stubGlobal('window', { matchMedia: () => ({ matches: reduce }), clearInterval, setInterval });

describe('arrival preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.setState({ states: { 'light.hall': light('on') } });
  });
  afterEach(() => {
    useArrivalPreview.getState().stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the home before anybody arrives, then each step in turn, and restores the real states on stop', () => {
    reduceMotion(false);
    useArrivalPreview.getState().play(steps);
    expect(useArrivalPreview.getState()).toMatchObject({ active: true, done: 0, total: 2 });
    expect(useStore.getState().states['light.hall'].state).toBe('off');
    expect(isReplaying()).toBe(true); // every write to Home Assistant is refused meanwhile

    vi.advanceTimersByTime(0);
    expect(useStore.getState().states['light.hall'].state).toBe('on');
    vi.advanceTimersByTime(1000);
    expect(useArrivalPreview.getState().done).toBe(2);
    expect(useStore.getState().states['light.hall'].state).toBe('off');

    useArrivalPreview.getState().stop();
    expect(useArrivalPreview.getState()).toMatchObject({ active: false, done: 0, total: 0 });
    expect(useStore.getState().states['light.hall'].state).toBe('on');
    expect(isReplaying()).toBe(false);
  });

  it('shows the finished model at once when motion is reduced', () => {
    reduceMotion(true);
    useArrivalPreview.getState().play(steps);
    expect(useArrivalPreview.getState().done).toBe(2);
    expect(useStore.getState().states['light.hall'].state).toBe('off');
  });

  it('does nothing for an empty sequence', () => {
    reduceMotion(false);
    useArrivalPreview.getState().play([]);
    expect(useArrivalPreview.getState().active).toBe(false);
    expect(useStore.getState().states['light.hall'].state).toBe('on');
  });

  it('stops when the owner switches to another plan', () => {
    reduceMotion(false);
    useArrivalPreview.getState().play(steps);
    useStore.setState({ plan: { ...useStore.getState().plan } });
    expect(useArrivalPreview.getState().active).toBe(false);
  });
});
