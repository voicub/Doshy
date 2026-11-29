import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeAnomalyScanUseCase } from '@test/features/anomaly/data/anomaly-scan.usecase.fake';
import {
  NOW,
  series,
  state,
  statesOf,
  wire,
} from '@test/features/anomaly/domain/anomaly.utils.fixture';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { ANOMALY_CACHE_MS } from '@/features/anomaly/domain/anomaly.constants';
import { ANOMALY_TYPES } from '@/features/anomaly/domain/anomaly.types';
import type { IAnomalyScanUseCase } from '@/features/anomaly/domain/anomaly-scan.usecase.interface';
import type { Anomaly } from '@/features/anomaly/domain/anomaly.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { HAState } from '@/features/devices/domain/ha-state.model';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const KITCHEN = 'sensor.kitchen_temp';
const plan = makePlan({ rooms: [makeRoom({ id: 'r1', name: 'Kitchen', tempEntity: KITCHEN })] });
const kitchenState = state(KITCHEN, '21', {
  device_class: 'temperature',
  unit_of_measurement: '°C',
});
const flatBattery = state('sensor.kitchen_temp_battery', '4', {
  device_class: 'battery',
  unit_of_measurement: '%',
});

const found: Anomaly = {
  id: 'level:sensor.kitchen_temp',
  rule: 'level',
  entity: KITCHEN,
  name: 'Kitchen',
  severity: 'warning',
  title: 'Warm',
  message: 'Warmer than normal',
  hints: [],
  since: 1,
  teachable: true,
  ratio: 2,
};

/** The storage the persisted store reads, replaced by a map with the same `bind` the real one has. */
function stubStorage(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  vi.doMock('@/core/services/db/db-storage.utils', () => ({
    dbStorage: () => ({
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      bind: () => undefined,
    }),
  }));
  return data;
}

async function load(
  opts: { stored?: Record<string, string>; states?: Record<string, HAState>; plan?: Plan } = {},
) {
  vi.resetModules(); // a fresh store, scan and back-off per test
  const data = stubStorage(opts.stored ?? {});
  const { create } = await import('zustand');
  const plans = create(() => ({
    plan: opts.plan ?? plan,
    states: opts.states ?? statesOf(kitchenState),
  }));
  const active = create(() => ({ id: 'p1' }));
  vi.doMock('@/features/plans/application/plans.store', () => ({ useStore: plans }));
  vi.doMock('@/features/plans/application/active-plan.store', () => ({ useActivePlan: active }));
  const scanner = bindFake<IAnomalyScanUseCase>(
    ANOMALY_TYPES.ScanUseCase,
    new FakeAnomalyScanUseCase(),
  ) as FakeAnomalyScanUseCase;
  const store = await import('@/features/anomaly/application/anomaly.store');
  return { data, plans, active, scanner, ...store };
}

describe('useAnomaly', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    vi.stubGlobal('window', globalThis); // the watch schedules with window.setTimeout
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetFakes();
  });

  describe('scan', () => {
    it('hands the watched sensors and the learned tolerances to the scan and keeps what it found', async () => {
      const { scanner, useAnomaly } = await load();
      const known = wire({ [KITCHEN]: series(() => 20) });
      scanner.result = { raw: [found], wire: known };
      useAnomaly.getState().setMode('quiet');
      await useAnomaly.getState().scan();
      const [watch, , fresh] = scanner.callsTo('scan')[0].args as [
        { subjects: { entity: string }[]; tolerance: unknown; now: number },
        AbortSignal,
        boolean,
      ];
      expect(watch.subjects.map((s) => s.entity)).toEqual([KITCHEN]);
      expect(watch.now).toBe(NOW);
      expect(fresh).toBe(false);
      expect(useAnomaly.getState()).toMatchObject({
        status: 'ready',
        error: null,
        raw: [found],
        wire: known,
        scannedAt: NOW,
      });
      expect(useAnomaly.getState().prefs.scan).toEqual({ at: NOW, count: 1 });
    });

    it('shows scanning while it reads, and does not start a second scan for the same sensors', async () => {
      const { scanner, useAnomaly } = await load();
      const release = scanner.holdNext('scan');
      const first = useAnomaly.getState().scan();
      expect(useAnomaly.getState().status).toBe('scanning');
      await useAnomaly.getState().scan();
      expect(scanner.callsTo('scan')).toHaveLength(1);
      release();
      await first;
      expect(useAnomaly.getState().status).toBe('ready');
    });

    it('reuses a good scan for 15 minutes, Check now always reads again', async () => {
      const { scanner, useAnomaly } = await load();
      await useAnomaly.getState().scan();
      vi.advanceTimersByTime(ANOMALY_CACHE_MS - 1000);
      await useAnomaly.getState().scan();
      expect(scanner.callsTo('scan')).toHaveLength(1);
      await useAnomaly.getState().scan(true);
      expect(scanner.callsTo('scan')).toHaveLength(2);
      expect(scanner.callsTo('scan')[1].args[2]).toBe(true);
      vi.advanceTimersByTime(ANOMALY_CACHE_MS + 1000);
      await useAnomaly.getState().scan();
      expect(scanner.callsTo('scan')).toHaveLength(3);
    });

    it('a failed scan says why, keeps the live rules and is not retried by the watch for 15 minutes', async () => {
      const { scanner, useAnomaly } = await load({ states: statesOf(kitchenState, flatBattery) });
      scanner.failNext('scan', new Error('Home Assistant HTTP 502'));
      await useAnomaly.getState().scan();
      expect(useAnomaly.getState()).toMatchObject({
        status: 'error',
        error: 'Home Assistant HTTP 502',
      });
      expect(useAnomaly.getState().raw.map((a) => a.id)).toEqual([
        'battery:sensor.kitchen_temp_battery',
      ]);

      vi.advanceTimersByTime(ANOMALY_CACHE_MS - 1000);
      await useAnomaly.getState().scan();
      expect(scanner.callsTo('scan')).toHaveLength(1);

      await useAnomaly.getState().scan(true);
      expect(scanner.callsTo('scan')).toHaveLength(2);
      expect(useAnomaly.getState().status).toBe('ready');
    });

    it('retries a failed scan after the back-off', async () => {
      const { scanner, useAnomaly } = await load();
      scanner.failNext('scan');
      await useAnomaly.getState().scan();
      vi.advanceTimersByTime(ANOMALY_CACHE_MS + 1000);
      await useAnomaly.getState().scan();
      expect(scanner.callsTo('scan')).toHaveLength(2);
      expect(useAnomaly.getState().status).toBe('ready');
    });

    it('drops the answer of a scan for sensors that are no longer the ones on the plan', async () => {
      const { scanner, plans, useAnomaly } = await load();
      scanner.result = { raw: [found], wire: null };
      const release = scanner.holdNext('scan');
      const pending = useAnomaly.getState().scan();
      plans.setState({ plan: makePlan({ rooms: [] }) });
      release();
      await pending;
      expect(useAnomaly.getState().raw).toEqual([]);
      expect(useAnomaly.getState().status).toBe('scanning');
    });

    it('a newer scan supersedes the one still running: only its answer counts', async () => {
      const { scanner, useAnomaly } = await load();
      const releaseOld = scanner.holdNext('scan');
      const old = useAnomaly.getState().scan();
      const signal = scanner.callsTo('scan')[0].args[1] as AbortSignal;
      scanner.result = { raw: [found], wire: null };
      await useAnomaly.getState().scan(true);
      expect(signal.aborted).toBe(true);
      releaseOld();
      await old;
      expect(useAnomaly.getState().raw).toEqual([found]);
    });
  });

  describe('syncLive', () => {
    it('shows what the live rules find without a scan', async () => {
      const { useAnomaly } = await load({ states: statesOf(kitchenState, flatBattery) });
      useAnomaly.getState().syncLive();
      expect(useAnomaly.getState().raw.map((a) => a.rule)).toEqual(['battery']);
    });

    it('keeps the learned findings of the scan of this plan and replaces the live ones', async () => {
      const { scanner, useAnomaly } = await load({ states: statesOf(kitchenState, flatBattery) });
      scanner.result = { raw: [found], wire: null };
      await useAnomaly.getState().scan();
      expect(useAnomaly.getState().raw.map((a) => a.id)).toEqual([found.id]);
      useAnomaly.getState().syncLive();
      expect(
        useAnomaly
          .getState()
          .raw.map((a) => a.id)
          .sort(),
      ).toEqual(['battery:sensor.kitchen_temp_battery', found.id].sort());
    });

    it('forgets the scan of another plan', async () => {
      const { scanner, active, useAnomaly } = await load();
      scanner.result = { raw: [found], wire: wire({}) };
      await useAnomaly.getState().scan();
      active.setState({ id: 'p2' });
      useAnomaly.getState().syncLive();
      expect(useAnomaly.getState()).toMatchObject({ raw: [], wire: null, scannedAt: null });
    });
  });

  describe('prefs', () => {
    it('snoozes one card for a week and hides it', async () => {
      const { useAnomaly } = await load();
      useAnomaly.getState().later(found.id);
      expect(useAnomaly.getState().prefs.snoozed[found.id]).toBe(NOW + 7 * 86_400_000);
    });

    it('"This is normal" widens the tolerance and takes the card off the list', async () => {
      const { scanner, useAnomaly } = await load();
      scanner.result = { raw: [found], wire: null };
      await useAnomaly.getState().scan();
      useAnomaly.getState().normal(found);
      expect(useAnomaly.getState().prefs.tolerance[KITCHEN]).toBeGreaterThan(1);
      expect(useAnomaly.getState().raw).toEqual([]);
    });

    it('restore forgets snoozes and tolerances and asks for a new scan', async () => {
      const { useAnomaly } = await load();
      await useAnomaly.getState().scan();
      useAnomaly.getState().later(found.id);
      useAnomaly.getState().normal(found);
      useAnomaly.getState().restore();
      expect(useAnomaly.getState().prefs).toMatchObject({
        snoozed: {},
        ignored: [],
        tolerance: {},
      });
      expect(useAnomaly.getState().scannedAt).toBeNull();
    });

    it('sets the alert mode and the banner stamps', async () => {
      const { useAnomaly } = await load();
      useAnomaly.getState().setMode('off');
      useAnomaly.getState().stamp({ [found.id]: 7 });
      expect(useAnomaly.getState().prefs).toMatchObject({
        alerts: 'off',
        raised: { [found.id]: 7 },
      });
    });
  });

  describe('persistence', () => {
    it('stores the prefs only', async () => {
      const { data, scanner, useAnomaly } = await load();
      scanner.result = { raw: [found], wire: wire({}) };
      await useAnomaly.getState().scan();
      useAnomaly.getState().setMode('quiet');
      const saved: { state: Record<string, unknown> } = JSON.parse(
        data.get('housey-anomaly') ?? '{}',
      );
      expect(Object.keys(saved.state)).toEqual(['prefs']);
      expect(saved.state.prefs).toMatchObject({ alerts: 'quiet' });
    });

    it('reads stored prefs field by field: what is not valid is dropped', async () => {
      const stored = {
        state: {
          prefs: {
            alerts: 'quiet',
            ignored: ['bad', 'battery:sensor.x'],
            tolerance: { [KITCHEN]: -4 },
          },
        },
        version: 0,
      };
      const { useAnomaly } = await load({ stored: { 'housey-anomaly': JSON.stringify(stored) } });
      expect(useAnomaly.getState().prefs).toMatchObject({
        alerts: 'quiet',
        ignored: ['battery:sensor.x'],
        tolerance: {},
      });
      expect(useAnomaly.getState().raw).toEqual([]);
    });

    it('starts with the defaults when the stored value is garbage', async () => {
      const { useAnomaly } = await load({
        stored: { 'housey-anomaly': JSON.stringify({ state: 'x', version: 0 }) },
      });
      expect(useAnomaly.getState().prefs.alerts).toBe('banner');
    });
  });

  describe('anomalyKey and startAnomalyWatch', () => {
    it('the key follows the home, the plan and the watched sensors', async () => {
      const { active, plans, anomalyKey } = await load();
      const first = anomalyKey();
      expect(first).toContain('|p1|');
      expect(first).toContain(KITCHEN);
      active.setState({ id: 'p2' });
      expect(anomalyKey()).not.toBe(first);
      plans.setState({ states: {} });
      expect(anomalyKey()).not.toContain(KITCHEN);
    });

    it('scans a second after it starts, and again when the plan changes', async () => {
      const { scanner, plans, startAnomalyWatch } = await load();
      const stop = startAnomalyWatch();
      expect(scanner.callsTo('scan')).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1000);
      expect(scanner.callsTo('scan')).toHaveLength(1);
      plans.setState({
        plan: makePlan({
          rooms: [makeRoom({ id: 'r2', name: 'Hall', tempEntity: 'sensor.hall_temp' })],
        }),
        states: statesOf(
          state('sensor.hall_temp', '19', {
            device_class: 'temperature',
            unit_of_measurement: '°C',
          }),
        ),
      });
      await vi.advanceTimersByTimeAsync(1000);
      expect(scanner.callsTo('scan')).toHaveLength(2);
      stop();
    });

    it('does nothing in the background while the alerts are off', async () => {
      const { scanner, useAnomaly, startAnomalyWatch } = await load();
      useAnomaly.getState().setMode('off');
      const stop = startAnomalyWatch();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(scanner.callsTo('scan')).toHaveLength(0);
      stop();
    });

    it('stops when asked', async () => {
      const { scanner, startAnomalyWatch } = await load();
      startAnomalyWatch()();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(scanner.callsTo('scan')).toHaveLength(0);
    });
  });
});
