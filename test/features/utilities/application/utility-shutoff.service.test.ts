import { beforeEach, describe, expect, it, vi } from 'vitest';
import { REPLAY_OFF } from '@/features/replay/domain/replay-gate.utils';
import type { ValveHit } from '@/features/utilities/domain/utilities-graph.utils';
import type { ShutoffRequest } from '@/features/utilities/domain/utilities-shutoff.utils';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { FakeHaStatesRepository } from '@test/features/devices/data/ha-states.http.repository.fake';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

// The service reads the plan on screen, the active plan and the home. A plain stand-in for each; the request store is the real one.
const world = vi.hoisted(() => ({ home: 'home-a' as string | null, refreshStates: vi.fn() }));
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return { useStore: create(() => ({ plan: {}, refreshStates: world.refreshStates })) };
});
vi.mock('@/features/plans/application/active-plan.store', async () => {
  const { create } = await import('zustand');
  return { useActivePlan: create(() => ({ id: 7, status: 'ready' })) };
});
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({
  currentHome: () => world.home,
  onHomeChange: () => () => undefined,
}));

const CHANGED = 'The plan or home changed. Review the pipe path again before operating a valve.';
const RELINKED = 'The valve link changed. Review it again before continuing.';

const valveItem = (id: string, kind: string, entity?: string): Item =>
  makeItem({ id, kind, entity });
const hit = (itemId: string, entity: string | undefined): ValveHit =>
  ({ itemId, entity, kind: 'ut_water_main', role: 'main', distance: 1 }) as ValveHit;

async function load(items: Item[]) {
  vi.resetModules();
  const plan: Plan = makePlan({ items });
  const { useStore } = await import('@/features/plans/application/plans.store');
  const { useActivePlan } = await import('@/features/plans/application/active-plan.store');
  const { useUtilitySafety } =
    await import('@/features/utilities/application/utility-safety-ui.store');
  const { setReplaying } = await import('@/features/replay/domain/replay-gate.utils');
  const { UtilityShutoffService: Service } =
    await import('@/features/utilities/application/utility-shutoff.service');
  const request: ShutoffRequest = {
    target: { medium: 'water', itemId: 'sensor' },
    home: 'home-a',
    planId: 7,
  };
  useStore.setState({ plan }, false);
  useActivePlan.setState({ id: 7, status: 'ready' } as never, false);
  useUtilitySafety.setState({ request });
  const repo = new FakeHaStatesRepository();
  return {
    service: new Service(repo),
    repo,
    setReplaying,
    plan,
    request,
    useStore,
    useActivePlan,
    useUtilitySafety,
  };
}

describe('the valve shut-off service', () => {
  beforeEach(() => {
    world.home = 'home-a';
    world.refreshStates.mockClear();
  });

  it('sends the close call of a valve and of a switch shut-off, and tells which valves moved', async () => {
    const { service, repo, plan, request } = await load([
      valveItem('v1', 'ut_water_main', 'valve.main'),
      valveItem('v2', 'ut_zone_valve', 'switch.zone'),
    ]);
    const done = vi.fn();

    await service.operate(
      request,
      plan,
      'close',
      [hit('v1', 'valve.main'), hit('v2', 'switch.zone')],
      done,
    );

    expect(repo.callsTo('callService').map((c) => c.args[0])).toEqual([
      { domain: 'valve', service: 'close_valve', entity_id: 'valve.main' },
      { domain: 'switch', service: 'turn_off', entity_id: 'switch.zone' },
    ]);
    expect(done.mock.calls.map(([v]) => (v as ValveHit).itemId)).toEqual(['v1', 'v2']);
    expect(world.refreshStates).toHaveBeenCalledTimes(1);
  });

  it('sends the open calls when reopening', async () => {
    const { service, repo, plan, request } = await load([
      valveItem('v1', 'ut_water_main', 'valve.main'),
      valveItem('v2', 'ut_zone_valve', 'switch.zone'),
    ]);

    await service.operate(
      request,
      plan,
      'open',
      [hit('v1', 'valve.main'), hit('v2', 'switch.zone')],
      vi.fn(),
    );

    expect(repo.callsTo('callService').map((c) => c.args[0])).toEqual([
      { domain: 'valve', service: 'open_valve', entity_id: 'valve.main' },
      { domain: 'switch', service: 'turn_on', entity_id: 'switch.zone' },
    ]);
  });

  it('stops at the first valve that fails, keeps the ones already sent and still reads the states again', async () => {
    const { service, repo, plan, request } = await load([
      valveItem('v1', 'ut_water_main', 'valve.main'),
      valveItem('v2', 'ut_zone_valve', 'valve.zone'),
      valveItem('v3', 'ut_zone_valve', 'valve.three'),
    ]);
    const done = vi.fn((valve: ValveHit) => {
      if (valve.itemId === 'v1') repo.failNext('callService', new Error('refused')); // the second valve is refused
    });

    const result = service.operate(
      request,
      plan,
      'close',
      [hit('v1', 'valve.main'), hit('v2', 'valve.zone'), hit('v3', 'valve.three')],
      done,
    );

    await expect(result).rejects.toThrow('refused');
    expect(done.mock.calls.map(([v]) => v.itemId)).toEqual(['v1']);
    expect(repo.callsTo('callService')).toHaveLength(2); // the third valve is never tried
    expect(world.refreshStates).toHaveBeenCalledTimes(1);
  });

  it('refuses a valve whose link is no longer the drawn one, and one that Doshy does not control', async () => {
    const { service, repo, plan, request } = await load([
      valveItem('v1', 'ut_water_main', 'valve.main'),
      valveItem('cover', 'ut_zone_valve', 'cover.garage'),
    ]);

    await expect(
      service.operate(request, plan, 'close', [hit('v1', 'valve.other')], vi.fn()),
    ).rejects.toThrow(RELINKED);
    await expect(
      service.operate(request, plan, 'close', [hit('cover', 'cover.garage')], vi.fn()),
    ).rejects.toThrow(RELINKED);
    await expect(
      service.operate(request, plan, 'close', [hit('gone', 'valve.main')], vi.fn()),
    ).rejects.toThrow(RELINKED);

    expect(repo.callsTo('callService')).toEqual([]);
  });

  describe('what cancels the call before it is sent', () => {
    it('another dialog request replaced the reviewed one', async () => {
      const { service, repo, plan, request, useUtilitySafety } = await load([
        valveItem('v1', 'ut_water_main', 'valve.main'),
      ]);
      useUtilitySafety.setState({ request: { ...request } });

      await expect(
        service.operate(request, plan, 'close', [hit('v1', 'valve.main')], vi.fn()),
      ).rejects.toThrow(CHANGED);

      expect(repo.callsTo('callService')).toEqual([]);
    });

    it('the dialog was closed', async () => {
      const { service, repo, plan, request, useUtilitySafety } = await load([
        valveItem('v1', 'ut_water_main', 'valve.main'),
      ]);
      useUtilitySafety.setState({ request: null });

      await expect(
        service.operate(request, plan, 'close', [hit('v1', 'valve.main')], vi.fn()),
      ).rejects.toThrow(CHANGED);

      expect(repo.callsTo('callService')).toEqual([]);
    });

    it('the home on screen changed', async () => {
      const { service, repo, plan, request } = await load([
        valveItem('v1', 'ut_water_main', 'valve.main'),
      ]);
      world.home = 'home-b';

      await expect(
        service.operate(request, plan, 'close', [hit('v1', 'valve.main')], vi.fn()),
      ).rejects.toThrow(CHANGED);

      expect(repo.callsTo('callService')).toEqual([]);
      expect(world.refreshStates).not.toHaveBeenCalled(); // the states of another home are not read for this request
    });

    it('another plan is on screen, or it is not ready', async () => {
      const { service, repo, plan, request, useActivePlan } = await load([
        valveItem('v1', 'ut_water_main', 'valve.main'),
      ]);

      useActivePlan.setState({ id: 8 } as never, false);
      await expect(
        service.operate(request, plan, 'close', [hit('v1', 'valve.main')], vi.fn()),
      ).rejects.toThrow(CHANGED);
      useActivePlan.setState({ id: 7, status: 'loading' } as never, false);
      await expect(
        service.operate(request, plan, 'close', [hit('v1', 'valve.main')], vi.fn()),
      ).rejects.toThrow(CHANGED);

      expect(repo.callsTo('callService')).toEqual([]);
    });

    it('the drawn plan was edited after the review', async () => {
      const { service, repo, plan, request, useStore } = await load([
        valveItem('v1', 'ut_water_main', 'valve.main'),
      ]);
      useStore.setState({ plan: { ...plan } }, false);

      await expect(
        service.operate(request, plan, 'close', [hit('v1', 'valve.main')], vi.fn()),
      ).rejects.toThrow(CHANGED);

      expect(repo.callsTo('callService')).toEqual([]);
    });

    it('a history replay is showing', async () => {
      const { service, repo, plan, request, setReplaying } = await load([
        valveItem('v1', 'ut_water_main', 'valve.main'),
      ]);
      setReplaying(true);

      await expect(
        service.operate(request, plan, 'close', [hit('v1', 'valve.main')], vi.fn()),
      ).rejects.toThrow(REPLAY_OFF);

      expect(repo.callsTo('callService')).toEqual([]);
    });
  });
});
