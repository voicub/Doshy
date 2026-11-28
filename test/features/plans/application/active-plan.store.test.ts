import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, NetError } from '@/core/services/db/db-http.utils';
import * as actions from '@/features/plans/application/active-plan.store';
import { useStore } from '@/features/plans/application/plans.store';
import { SwitchRefused } from '@/features/plans/domain/plan-sync.errors';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';
import { FakePlanSync } from '@test/features/plans/domain/plan-sync.service.fake';
import {
  FakePlansClient,
  type SeedPlan,
} from '@test/features/plans/domain/plans.http.repository.fake';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const drawing = makePlan({ walls: [makeWall()] });
const seed: SeedPlan[] = [
  { name: 'Home', plan: drawing },
  { name: 'Garage', plan: drawing },
  { name: 'Studio', plan: drawing },
];

/**
 * A store in its initial state on a fresh fake server and sync engine, after the first sync. The store modules are loaded once (their import graph is
 * about a second to load) and resolve their client and engine with `getInjection` when an action runs, so each test binds its own fakes.
 */
async function load(plans = seed) {
  actions.useActivePlan.setState(actions.useActivePlan.getInitialState(), true);
  useStore.setState(useStore.getInitialState(), true);
  const client = bindFake(PLANS_TYPES.PlansClient, new FakePlansClient({ plans }));
  const sync = bindFake(PLANS_TYPES.PlanSync, new FakePlanSync(client));
  await sync.ready();
  const names = () => actions.useActivePlan.getState().list?.map((d) => d.name);
  return { client, sync, ApiError, NetError, SwitchRefused, useStore, names, ...actions };
}

describe('active plan store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetFakes();
  });

  describe('what the sync engine publishes', () => {
    it('shows the home plan and the list once the first sync is done', async () => {
      const { useActivePlan, names } = await load();

      expect(useActivePlan.getState()).toMatchObject({
        id: 1,
        defaultId: 1,
        status: 'ready',
        notice: null,
        error: null,
        undo: null,
      });
      expect(names()).toEqual(['Home', 'Garage', 'Studio']);
    });

    it('finds the plan on screen in the list', async () => {
      const { activeDashboard, switchPlan } = await load();
      expect(activeDashboard()).toMatchObject({ id: 1, name: 'Home' });

      await switchPlan(2);

      expect(activeDashboard()).toMatchObject({ id: 2, name: 'Garage' });
    });

    it('says the plan on screen was removed elsewhere, and forgets the message when dismissed', async () => {
      const { client, sync, useActivePlan, switchPlan, dismissNotice } = await load();
      await switchPlan(2);
      client.serverDelete(2);

      await sync.refreshPlans();

      expect(useActivePlan.getState()).toMatchObject({ id: 1, notice: 'plan-removed' });
      dismissNotice();
      expect(useActivePlan.getState().notice).toBeNull();
    });
  });

  describe('problems', () => {
    it('keeps the code of a refusal the server gave and rethrows it', async () => {
      const { client, ApiError, useActivePlan, renamePlan } = await load();
      client.failNext(
        'patchDashboard',
        new ApiError(409, 'name_taken', 'Another plan already has that name.'),
      );

      await expect(renamePlan(1, 'Garage')).rejects.toBeInstanceOf(ApiError);

      expect(useActivePlan.getState().error).toEqual({
        code: 'name_taken',
        message: 'Another plan already has that name.',
      });
    });

    it('says offline when the server cannot be reached', async () => {
      const { client, NetError, useActivePlan, switchPlan } = await load();
      client.failNext('fetchPlan', new NetError('down'));

      await expect(switchPlan(2)).rejects.toBeInstanceOf(NetError);

      expect(useActivePlan.getState().error).toMatchObject({ code: 'offline' });
      expect(useActivePlan.getState().id).toBe(1);
    });

    it('says unsaved when edits are still waiting, and stays on the plan', async () => {
      const { sync, SwitchRefused, useActivePlan, switchPlan } = await load();
      sync.hasUnsavedEdits = true;

      await expect(switchPlan(2)).rejects.toBeInstanceOf(SwitchRefused);

      expect(useActivePlan.getState()).toMatchObject({ id: 1, error: { code: 'unsaved' } });
      expect(useActivePlan.getState().error?.message).toContain('waiting to be saved');
    });

    it('gives a plain code to anything unexpected', async () => {
      const { client, useActivePlan, reloadPlans } = await load();
      client.failNext('fetchDashboards', new TypeError('boom'));

      await expect(reloadPlans()).rejects.toBeInstanceOf(TypeError);

      expect(useActivePlan.getState().error).toMatchObject({ code: 'error' });
    });

    it('forgets the last problem when the next action starts, or when cleared', async () => {
      const { client, ApiError, useActivePlan, renamePlan, clearError } = await load();
      client.failNext('patchDashboard', new ApiError(400, 'bad_request', 'Give the plan a name.'));
      await renamePlan(1, '').catch(() => undefined);
      expect(useActivePlan.getState().error).not.toBeNull();

      await renamePlan(1, 'Flat');
      expect(useActivePlan.getState().error).toBeNull();

      client.failNext('patchDashboard', new ApiError(400, 'bad_request', 'Give the plan a name.'));
      await renamePlan(1, '').catch(() => undefined);
      clearError();
      expect(useActivePlan.getState().error).toBeNull();
    });
  });

  describe('switchPlan', () => {
    it('shows the other plan and clears the room focus of the old one', async () => {
      const { useActivePlan, useStore, switchPlan } = await load();
      useStore.getState().setIsolatedRoom('kitchen');
      expect(useStore.getState()).toMatchObject({ isolatedRoom: 'kitchen', focusRoom: 'kitchen' });

      await switchPlan(3);

      expect(useActivePlan.getState().id).toBe(3);
      expect(useStore.getState()).toMatchObject({ isolatedRoom: null, focusRoom: null });
    });

    it('keeps the old room focus when the switch fails', async () => {
      const { sync, useStore, switchPlan } = await load();
      useStore.getState().setIsolatedRoom('kitchen');
      sync.hasUnsavedEdits = true;

      await switchPlan(3).catch(() => undefined);

      expect(useStore.getState().isolatedRoom).toBe('kitchen');
    });

    it('reads the list again when the plan asked for is gone, so the list says so', async () => {
      const { client, ApiError, useActivePlan, names, switchPlan } = await load();
      client.serverDelete(2);
      expect(names()).toContain('Garage');

      await expect(switchPlan(2)).rejects.toBeInstanceOf(ApiError);

      expect(useActivePlan.getState().error).toMatchObject({ code: 'not_found' });
      expect(names()).toEqual(['Home', 'Studio']);
    });

    it('rewrites the kiosk address to the new plan, and leaves other addresses alone', async () => {
      const replaceState = vi.fn();
      vi.stubGlobal('history', { state: null, replaceState });
      vi.stubGlobal('location', { search: '?plan=1', pathname: '/', hash: '#x' });
      const { switchPlan } = await load();

      await switchPlan(2);
      expect(replaceState).toHaveBeenCalledWith(null, '', '/?plan=2#x');

      replaceState.mockClear();
      vi.stubGlobal('location', { search: '', pathname: '/', hash: '' });
      await switchPlan(3);
      expect(replaceState).not.toHaveBeenCalled();
    });
  });

  describe('createPlan', () => {
    it('makes a blank plan from the blank apartment and shows it', async () => {
      const { client, useActivePlan, names, createPlan } = await load();

      const made = await createPlan({ from: 'blank', name: 'Flat', color: '#112233' });

      expect(client.callsTo('createDashboard')[0].args[0]).toMatchObject({
        name: 'Flat',
        color: '#112233',
        format: STARTER_VERSION,
        plan: { walls: expect.any(Array), rooms: expect.any(Array) },
      });
      expect(useActivePlan.getState().id).toBe(made.id);
      expect(names()).toEqual(['Home', 'Garage', 'Studio', 'Flat']);
    });

    it('makes a starter plan that has a drawing', async () => {
      const { client, createPlan } = await load();

      await createPlan({ from: 'starter', name: 'Demo' });

      const body = client.callsTo('createDashboard')[0].args[0] as { plan: { walls: unknown[] } };
      expect(body.plan.walls.length).toBeGreaterThan(0);
    });

    it('stays on the current plan when asked not to switch', async () => {
      const { useActivePlan, names, createPlan } = await load();

      await createPlan({ from: 'blank', name: 'Flat', switchTo: false });

      expect(useActivePlan.getState().id).toBe(1);
      expect(names()).toContain('Flat');
    });

    it('gives an imported plan a free name when its own is taken', async () => {
      const { client, createPlan } = await load();

      const made = await createPlan({ from: 'import', name: 'home', plan: drawing });

      expect(client.callsTo('createDashboard')[0].args[0]).toMatchObject({
        name: 'home 2',
        plan: drawing,
      });
      expect(made.name).toBe('home 2');
    });

    it('does not switch and says why when the server refuses the name', async () => {
      const { client, useActivePlan, createPlan } = await load();

      await expect(createPlan({ from: 'blank', name: 'Home' })).rejects.toMatchObject({
        code: 'name_taken',
      });

      expect(useActivePlan.getState()).toMatchObject({ id: 1, error: { code: 'name_taken' } });
      expect(client.dashboards).toHaveLength(3);
    });

    describe('duplicate', () => {
      it('copies the plan under "<name> copy" and shows the copy', async () => {
        const { client, useActivePlan, createPlan } = await load();

        const copy = await createPlan({ from: 'duplicate', sourceId: 2 });

        expect(client.callsTo('createDashboard')[0].args[0]).toEqual({ fromId: 2 });
        expect(copy.name).toBe('Garage copy');
        expect(client.stored(copy.id)).toEqual({ plan: drawing, rev: 1 });
        expect(useActivePlan.getState().id).toBe(copy.id);
      });

      it('waits for the edits of the plan on screen to be sent, so the copy holds them', async () => {
        const { client, sync, createPlan } = await load();
        const release = sync.holdNext('flushNow');

        const done = createPlan({ from: 'duplicate', sourceId: 1, name: 'Copy' });
        await vi.advanceTimersByTimeAsync(0);
        expect(client.callsTo('createDashboard')).toHaveLength(0);

        release();
        await done;
        expect(client.callsTo('createDashboard')[0].args[0]).toEqual({ fromId: 1, name: 'Copy' });
      });

      it('moves the copy to another home after creating it', async () => {
        const { client, createPlan } = await load([
          { name: 'Home', plan: drawing, haConnection: 'cabin' },
        ]);

        const copy = await createPlan({ from: 'duplicate', sourceId: 1, haConnection: null });

        expect(client.callsTo('patchDashboard')).toHaveLength(1);
        expect(client.callsTo('patchDashboard')[0].args).toEqual([copy.id, { haConnection: null }]);
        expect(client.dashboards.find((d) => d.id === copy.id)?.haConnection).toBeNull();
      });

      it('leaves the home alone when the copy should keep the one it has', async () => {
        const { client, createPlan } = await load([
          { name: 'Home', plan: drawing, haConnection: 'cabin' },
        ]);

        await createPlan({ from: 'duplicate', sourceId: 1 });
        await createPlan({ from: 'duplicate', sourceId: 1, haConnection: 'cabin' });

        expect(client.callsTo('patchDashboard')).toHaveLength(0);
      });
    });
  });

  describe('editPlan and renamePlan', () => {
    it('changes the identity and shows it in the list', async () => {
      const { useActivePlan, editPlan, renamePlan } = await load();

      await editPlan(2, { icon: 'car', color: '#aabbcc', description: 'Tools' });
      await renamePlan(2, 'Workshop');

      expect(useActivePlan.getState().list?.find((d) => d.id === 2)).toMatchObject({
        name: 'Workshop',
        icon: 'car',
        color: '#aabbcc',
        description: 'Tools',
      });
    });

    it('returns the changed plan', async () => {
      const { renamePlan } = await load();

      await expect(renamePlan(3, 'Office')).resolves.toMatchObject({ id: 3, name: 'Office' });
    });
  });

  describe('deletePlan', () => {
    it('refuses the home plan before anything moves', async () => {
      const { client, sync, useActivePlan, deletePlan } = await load();

      await expect(deletePlan(1)).rejects.toMatchObject({ status: 409, code: 'is_default' });

      expect(useActivePlan.getState()).toMatchObject({ error: { code: 'is_default' }, undo: null });
      expect(client.callsTo('deleteDashboard')).toHaveLength(0);
      expect(sync.callsTo('switchPlanTo')).toHaveLength(0);
    });

    it('refuses the last plan before anything moves', async () => {
      const { client, deletePlan } = await load([{ name: 'Home', plan: drawing }]);

      await expect(deletePlan(2)).rejects.toMatchObject({ status: 409, code: 'last_plan' });

      expect(client.callsTo('deleteDashboard')).toHaveLength(0);
    });

    it('removes the plan from the list and offers an undo', async () => {
      const { useActivePlan, names, deletePlan } = await load();

      await deletePlan(2);

      expect(names()).toEqual(['Home', 'Studio']);
      expect(useActivePlan.getState().undo).toEqual({ id: 2, name: 'Garage' });
      expect(useActivePlan.getState().id).toBe(1);
    });

    it('shows the home plan first when the plan on screen is deleted', async () => {
      const { sync, useActivePlan, switchPlan, deletePlan } = await load();
      await switchPlan(2);

      await deletePlan(2);

      expect(sync.callsTo('switchPlanTo').map((c) => c.args[0])).toEqual([2, 1]);
      expect(useActivePlan.getState()).toMatchObject({ id: 1, notice: null });
    });

    it('keeps the plan when the screen cannot leave it yet', async () => {
      const { client, sync, useActivePlan, switchPlan, deletePlan } = await load();
      await switchPlan(2);
      sync.hasUnsavedEdits = true;

      await expect(deletePlan(2)).rejects.toMatchObject({
        message: expect.stringContaining('waiting'),
      });

      expect(client.callsTo('deleteDashboard')).toHaveLength(0);
      expect(useActivePlan.getState()).toMatchObject({
        id: 2,
        undo: null,
        error: { code: 'unsaved' },
      });
    });

    it('takes the undo away after ten seconds', async () => {
      const { useActivePlan, deletePlan } = await load();
      await deletePlan(2);

      await vi.advanceTimersByTimeAsync(9_999);
      expect(useActivePlan.getState().undo).not.toBeNull();
      await vi.advanceTimersByTimeAsync(1);
      expect(useActivePlan.getState().undo).toBeNull();
    });

    it('offers the undo of the latest delete only, for ten seconds from that delete', async () => {
      const { useActivePlan, deletePlan } = await load();
      await deletePlan(2);
      await vi.advanceTimersByTimeAsync(6_000);
      await deletePlan(3);

      await vi.advanceTimersByTimeAsync(5_000); // ten seconds after the first delete
      expect(useActivePlan.getState().undo).toEqual({ id: 3, name: 'Studio' });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(useActivePlan.getState().undo).toBeNull();
    });
  });

  describe('undoDeletePlan', () => {
    it('brings the plan back at the end of the list and clears the undo', async () => {
      const { client, useActivePlan, names, deletePlan, undoDeletePlan } = await load();
      await deletePlan(2);

      const back = await undoDeletePlan();

      expect(back).toMatchObject({ id: 2, name: 'Garage' });
      expect(names()).toEqual(['Home', 'Garage', 'Studio']);
      expect(useActivePlan.getState().undo).toBeNull();
      expect(client.stored(2).plan).toEqual(drawing);
    });

    it('does nothing when nothing was deleted, or the time is up', async () => {
      const { client, deletePlan, undoDeletePlan } = await load();
      await expect(undoDeletePlan()).resolves.toBeNull();

      await deletePlan(2);
      await vi.advanceTimersByTimeAsync(10_000);
      await expect(undoDeletePlan()).resolves.toBeNull();

      expect(client.callsTo('undeleteDashboard')).toHaveLength(0);
    });

    it('keeps the undo and says why when the server cannot bring it back', async () => {
      const { client, ApiError, useActivePlan, deletePlan, undoDeletePlan } = await load();
      await deletePlan(2);
      client.failNext(
        'undeleteDashboard',
        new ApiError(410, 'gone', 'That plan was deleted too long ago to bring back.'),
      );

      await expect(undoDeletePlan()).rejects.toMatchObject({ code: 'gone' });

      expect(useActivePlan.getState()).toMatchObject({ undo: { id: 2 }, error: { code: 'gone' } });
    });
  });

  describe('setDefaultPlan, reorderPlans and reloadPlans', () => {
    it('makes another plan the home plan and shows it in the state', async () => {
      const { useActivePlan, setDefaultPlan } = await load();

      await setDefaultPlan(3);

      expect(useActivePlan.getState().defaultId).toBe(3);
    });

    it('lets the old home plan be deleted once another is the home plan', async () => {
      const { names, setDefaultPlan, deletePlan } = await load();
      await setDefaultPlan(2);

      await deletePlan(1);

      expect(names()).toEqual(['Garage', 'Studio']);
    });

    it('shows the new order, with the plans not named following in their order', async () => {
      const { names, reorderPlans } = await load();

      await reorderPlans([3, 1]);

      expect(names()).toEqual(['Studio', 'Home', 'Garage']);
    });

    it('reads what another device changed', async () => {
      const { client, names, reloadPlans } = await load();
      await client.createDashboard({ name: 'Cabin' });
      expect(names()).not.toContain('Cabin');

      await reloadPlans();

      expect(names()).toContain('Cabin');
    });
  });
});
