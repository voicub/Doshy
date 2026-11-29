import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { makeItem, makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const NOW = Date.parse('2026-01-01T12:00:00Z');

/**
 * The three stores the alert queue reads from other features are stood in for by small zustand stores of the same shape:
 * the settings storage by a map, the home health scan, and the barometer.
 */
async function load(saved?: Record<string, string>) {
  vi.resetModules();
  const data = new Map(Object.entries(saved ?? {}));
  const bound: (() => void)[] = [];
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: (fn: () => void) => void bound.push(fn),
    }),
  }));
  vi.doMock('@/features/anomaly/application/anomaly.store', async () => {
    const { create } = await import('zustand');
    const useAnomaly = create(() => ({
      prefs: { alerts: 'quiet', raised: {} as Record<string, number> },
      raw: [] as unknown[],
      scannedFor: '',
      stamp: () => undefined,
    }));
    return { useAnomaly, anomalyKey: () => 'key' };
  });
  vi.doMock('@/features/appliances/application/use-pressure', async () => {
    const { create } = await import('zustand');
    return { usePressure: create(() => ({ reading: null, tendency: undefined })) };
  });
  vi.doMock('@/features/appliances/application/pressure-prefs.store', async () => {
    const { create } = await import('zustand');
    return { usePressurePrefs: create(() => ({ alerts: false })) };
  });
  const { useStore } = await import('@/features/plans/application/plans.store');
  const store = await import('@/features/alerts/application/alerts.store');
  return { data, useStore, ...store };
}

const leak = (state = 'on'): Record<string, HAState> => ({
  'binary_sensor.leak': {
    entity_id: 'binary_sensor.leak',
    state,
    attributes: { device_class: 'moisture', friendly_name: 'Kitchen leak' },
    last_changed: new Date(NOW - 60_000).toISOString(),
  },
});
const plan = makePlan({
  rooms: [makeRoom({ id: 'kitchen', name: 'Kitchen' })],
  items: [makeItem({ id: 'sink', x: 1, y: 1, entity: 'binary_sensor.leak' })],
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubGlobal('window', globalThis); // the engine schedules with window.setTimeout
});
afterEach(() => {
  vi.useRealTimers();
});

describe('useAlerts.sync', () => {
  it('lists what is wrong and reports the alert that just started once', async () => {
    const { useAlerts } = await load();
    const first = useAlerts.getState().sync(plan, leak(), NOW);
    expect(first.started.map((a) => a.id)).toEqual(['leak:binary_sensor.leak']);
    expect(useAlerts.getState().queue).toHaveLength(1);
    const second = useAlerts.getState().sync(plan, leak(), NOW + 1000);
    expect(second.started).toEqual([]);
  });

  it('reports the id of an alert that cleared, and a returning problem is new again', async () => {
    const { useAlerts } = await load();
    useAlerts.getState().sync(plan, leak(), NOW);
    const gone = useAlerts.getState().sync(plan, leak('off'), NOW + 1000);
    expect(gone.gone).toEqual(['leak:binary_sensor.leak']);
    expect(useAlerts.getState().queue).toEqual([]);
    expect(useAlerts.getState().sync(plan, leak(), NOW + 2000).started).toHaveLength(1);
  });

  it('keeps the same queue array while nothing changed', async () => {
    const { useAlerts } = await load();
    useAlerts.getState().sync(plan, leak(), NOW);
    const queue = useAlerts.getState().queue;
    useAlerts.getState().sync(plan, leak(), NOW + 1000);
    expect(useAlerts.getState().queue).toBe(queue);
  });

  it('acknowledging takes it out of the queue, and it stays out while it lasts', async () => {
    const { useAlerts } = await load();
    useAlerts.getState().sync(plan, leak(), NOW);
    useAlerts.getState().acknowledge();
    expect(useAlerts.getState().queue).toEqual([]);
    useAlerts.getState().sync(plan, leak(), NOW + 1000);
    expect(useAlerts.getState().queue).toEqual([]);
    expect(useAlerts.getState().active).toHaveLength(1);
  });

  it('snoozing hides it for ten minutes, then it comes back', async () => {
    const { useAlerts } = await load();
    useAlerts.getState().sync(plan, leak(), NOW);
    useAlerts.getState().snooze(['leak:binary_sensor.leak']);
    expect(useAlerts.getState().queue).toEqual([]);
    vi.setSystemTime(NOW + 11 * 60_000);
    useAlerts.getState().sync(plan, leak(), NOW + 11 * 60_000);
    expect(useAlerts.getState().queue).toHaveLength(1);
  });

  it('shows nothing and remembers nothing when alerts are off', async () => {
    const { useAlerts } = await load();
    useAlerts.getState().sync(plan, leak(), NOW);
    useAlerts.getState().setMode('off');
    expect(useAlerts.getState().sync(plan, leak(), NOW + 1000)).toEqual({ started: [], gone: [] });
    expect(useAlerts.getState()).toMatchObject({ active: [], queue: [] });
    useAlerts.getState().setMode('banner');
    expect(useAlerts.getState().sync(plan, leak(), NOW + 2000).started).toHaveLength(1);
  });
});

describe('useAlerts settings', () => {
  it('keeps the open minutes inside their range', async () => {
    const { useAlerts } = await load();
    useAlerts.getState().setOpenMinutes(9999);
    expect(useAlerts.getState().openMinutes).toBe(240);
    useAlerts.getState().setOpenMinutes(0);
    expect(useAlerts.getState().openMinutes).toBe(1);
  });

  it('falls back to the defaults for a stale or hand edited value', async () => {
    const stored = JSON.stringify({
      state: { mode: 'loud', sound: 'yes', openMinutes: 'x' },
      version: 0,
    });
    const { useAlerts } = await load({ 'housey-alerts': stored });
    await useAlerts.persist.rehydrate();
    expect(useAlerts.getState()).toMatchObject({ mode: 'focus', sound: false, openMinutes: 15 });
  });
});

describe('startAlertEngine', () => {
  it('works out the alerts after a plan or state change and calls back with the ones that started', async () => {
    const { startAlertEngine, useAlerts, useStore } = await load();
    const onStarted = vi.fn();
    const onGone = vi.fn();
    useStore.setState({ plan, states: leak() });
    const stop = startAlertEngine({ onStarted, onGone });
    await vi.advanceTimersByTimeAsync(1100);
    expect(onStarted).toHaveBeenCalledTimes(1);
    expect(useAlerts.getState().queue).toHaveLength(1);
    useStore.setState({ states: leak('off') });
    await vi.advanceTimersByTimeAsync(1100);
    expect(onGone).toHaveBeenCalledWith(['leak:binary_sensor.leak']);
    stop();
  });

  it('stops on its own function', async () => {
    const { startAlertEngine, useStore } = await load();
    const onStarted = vi.fn();
    useStore.setState({ plan, states: {} });
    const stop = startAlertEngine({ onStarted, onGone: vi.fn() });
    stop();
    useStore.setState({ states: leak() });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(onStarted).not.toHaveBeenCalled();
  });
});
