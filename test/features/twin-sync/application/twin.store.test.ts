import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { FakeTwinRegistryClient } from '@test/features/twin-sync/data/twin-registry.http.repository.fake';
import { NOW } from '@test/features/twin-sync/twin-house.fixture';
import { makeFlat } from '@test/features/twin-sync/twin-small.fixture';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import { TWIN_TYPES } from '@/features/twin-sync/domain/twin.types';
import type { ITwinRegistryClient } from '@/features/twin-sync/domain/twin-registry.http.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

/** The plan store is large and needs a browser; the twin only reads `plan` and `states` and calls `editPlan`, so a small store stands in. */
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  const useStore = create<{
    plan: Plan;
    states: Record<string, HAState>;
    past: Plan[];
    editPlan: (fn: (p: Plan) => Plan) => void;
  }>((set) => ({
    plan: { walls: [], openings: [], rooms: [], items: [] },
    states: {},
    past: [],
    editPlan: (fn) => set((s) => ({ plan: fn(s.plan), past: [...s.past, s.plan] })),
  }));
  return { useStore };
});

let scope: FakeHomeScope;
const flat = makeFlat();

async function load(registry: HaRegistry = flat.registry, timers = false) {
  vi.resetModules();
  if (timers) vi.useFakeTimers();
  else vi.useFakeTimers({ toFake: ['Date'] });
  (await import('@/core/services/home-assistant/ha-home.utils')).bindHomeScope(scope);
  const client = bindFake<ITwinRegistryClient & FakeTwinRegistryClient>(
    TWIN_TYPES.RegistryClient,
    new FakeTwinRegistryClient(registry),
  );
  vi.setSystemTime(NOW); // the states of the fixture were written at NOW
  vi.stubGlobal('window', globalThis); // the store keeps its timers on window
  const gate = await import('@/features/replay/domain/replay-gate.utils');
  const plans = await import('@/features/plans/application/plans.store');
  plans.useStore.setState({ plan: flat.plan, states: flat.states, past: [] }); // the mocked store module outlives resetModules: start every test from nothing
  return { client, plans, gate, ...(await import('@/features/twin-sync/application/twin.store')) };
}

beforeEach(() => {
  scope = new FakeHomeScope(null);
});
afterEach(() => {
  resetFakes();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('useTwin', () => {
  it('reads the registries once and compares the plan on screen with them', async () => {
    const { client, useTwin } = await load();
    await Promise.all([useTwin.getState().load(), useTwin.getState().load()]);
    await useTwin.getState().load();
    expect(client.callsTo('fetch')).toHaveLength(1);
    const { status, report } = useTwin.getState();
    expect(status).toBe('ready');
    expect(report?.findings.length).toBeGreaterThan(0);
    expect(report?.health.score).not.toBeNull();
  });

  it('keeps the error and retries on the next call', async () => {
    const { client, useTwin } = await load();
    client.failNext('fetch', new Error('HTTP 502'));
    await useTwin.getState().load();
    expect(useTwin.getState()).toMatchObject({ status: 'error', error: 'HTTP 502', report: null });
    await useTwin.getState().load();
    expect(useTwin.getState().status).toBe('ready');
  });

  it('applies a fix as one edit of the plan and compares again', async () => {
    const { plans, useTwin } = await load();
    await useTwin.getState().load();
    const before = useTwin.getState().report?.health.score ?? 0;
    const bulk = (useTwin.getState().report?.findings ?? []).flatMap((f) =>
      f.fixes.filter((x) => x.bulk).map((x) => x.action),
    );
    expect(bulk.length).toBeGreaterThan(1);
    expect(useTwin.getState().apply(bulk)).toBe(true);
    expect(plans.useStore.getState().past.length).toBe(1);
    expect(plans.useStore.getState().plan.rooms[0].tempEntity).toBe('sensor.kitchen_temperature');
    expect(useTwin.getState().report?.health.score ?? 0).toBeGreaterThan(before);
  });

  it('refuses to change the plan while a replay shows the past', async () => {
    const { plans, gate, useTwin } = await load();
    await useTwin.getState().load();
    gate.setReplaying(true);
    expect(useTwin.getState().apply([{ type: 'ignore', ids: ['room-no-area:study'] }])).toBe(false);
    expect(plans.useStore.getState().past.length).toBe(0);
    const report = useTwin.getState().report;
    useTwin.getState().recompute();
    expect(useTwin.getState().report).toBe(report);
  });

  it('runs a confirmed sync as one edit', async () => {
    const { plans, useTwin } = await load();
    await useTwin.getState().load();
    const { planSync, defaultChoice } = await import('@/features/twin-sync/domain/twin-sync.utils');
    const registry = useTwin.getState().registry;
    if (!registry) throw new Error('no registry');
    const sync = planSync({ plan: flat.plan, states: flat.states, registry, now: Date.now() });
    const result = useTwin.getState().sync(sync, defaultChoice(sync));
    expect(result?.rooms).toBe(1);
    expect(plans.useStore.getState().past.length).toBe(1);
    expect(plans.useStore.getState().plan.twin?.syncedAt).toBeDefined();
  });

  it('restores an ignored finding', async () => {
    const { plans, useTwin } = await load();
    await useTwin.getState().load();
    useTwin.getState().apply([{ type: 'ignore', ids: ['room-no-area:study'] }]);
    expect(plans.useStore.getState().plan.twin?.ignored?.['room-no-area:study']).toBeDefined();
    useTwin.getState().restore('room-no-area:study');
    expect(plans.useStore.getState().plan.twin).toBeUndefined();
  });

  it('drops the registry of the previous home and loads the new home while a watch runs', async () => {
    const { client, useTwin, startTwinWatch } = await load();
    const stop = startTwinWatch(true);
    await useTwin.getState().load();
    client.set({ ...flat.registry, areas: [{ id: 'attic', name: 'Attic', floorId: null }] });
    scope.switchTo('other');
    await vi.waitFor(() =>
      expect(useTwin.getState().registry?.areas.map((a) => a.id)).toEqual(['attic']),
    );
    stop();
  });

  it('drops the registry of the previous home and reads nothing while no screen watches the twin', async () => {
    const { client, useTwin } = await load();
    await useTwin.getState().load();
    scope.switchTo('other');
    expect(useTwin.getState()).toMatchObject({ registry: null, status: 'idle', report: null });
    expect(client.callsTo('fetch')).toHaveLength(1);
  });
});

describe('startTwinWatch', () => {
  async function watch(eco: boolean) {
    const m = await load(flat.registry, true);
    await m.useTwin.getState().load();
    const stop = m.startTwinWatch(eco);
    const stamp = () => m.useTwin.getState().report; // a new object at every comparison
    return { ...m, stop, stamp };
  }

  it('compares a moment after the plan was edited', async () => {
    const { plans, stop, stamp } = await watch(true);
    const before = stamp();
    plans.useStore.setState({ plan: { ...flat.plan, items: [] } });
    expect(stamp()).toBe(before);
    await vi.advanceTimersByTimeAsync(500);
    expect(stamp()).not.toBe(before);
    stop();
  });

  it('follows the states at most every fifteen seconds, and not at all in Eco', async () => {
    const eco = await watch(true);
    const ecoBefore = eco.stamp();
    eco.plans.useStore.setState({ states: { ...flat.states } });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(eco.stamp()).toBe(ecoBefore);
    eco.stop();

    const full = await watch(false);
    const before = full.stamp();
    for (let i = 0; i < 5; i++) full.plans.useStore.setState({ states: { ...flat.states } });
    await vi.advanceTimersByTimeAsync(16_000);
    const once = full.stamp();
    expect(once).not.toBe(before);
    await vi.advanceTimersByTimeAsync(1000);
    expect(full.stamp()).toBe(once);
    full.stop();
  });
});
