import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FORMAT, bootEngine, markerOf, planOf } from './plan-sync-engine.harness';

// Unit scenarios of the plan sync engine on FakePlansClient and a stand-in browser. The two integration scenarios against the real data layer are
// plan-sync.service.test.ts and plan-sync.service.pinned.test.ts; these cover the timing and the decisions with no database.
const DEBOUNCE_MS = 800;

// every scenario loads the engine's modules afresh (`bootEngine` resets them), the first one also pays for the cold transform: a roomy deadline
describe('PlanSyncService', { timeout: 30_000 }, () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('at start', () => {
    it('opens plan 1 and sends nothing when this device already holds the server plan', async () => {
      const t = await bootEngine();

      expect(t.state()).toMatchObject({ status: 'ready', id: 1 });
      expect(t.sync.activePlanId()).toBe(1);
      expect(t.client.callsTo('savePlan')).toHaveLength(0);
      expect(t.client.callsTo('saveSettings')).toHaveLength(0);
      expect(t.rehydrations()).toBe(0);
    });

    it("takes the server's newer plan and keeps the one it replaces in the stash", async () => {
      const t = await bootEngine({
        server: 'old',
        before: (client) => client.serverEdit(1, planOf('new')),
      });

      expect(t.local()).toBe('new');
      expect(t.rehydrations()).toBe(1);
      expect(t.meta().rev).toBe(2);
      const [kept] = t.sync.stashEntries();
      expect(kept.reason).toBe("before taking the server's plan");
      expect(markerOf(t.browser.ls.get(`housey-plan-before-load-${kept.slot}`))).toBe('old');
      expect(t.client.callsTo('saveVersion')).toHaveLength(0);
    });

    it('keeps the local copy and says offline when the server cannot be reached, then opens a second later', async () => {
      const t = await bootEngine({
        settle: false,
        before: (client, { NetError }) => client.failNext('fetchSettings', new NetError('down')),
      });

      await t.settle(0);
      expect(t.state().status).toBe('booting');
      expect(t.useSync.getState().phase).toBe('offline');
      expect(t.local()).toBe('home');

      await t.settle(999);
      expect(t.client.callsTo('fetchSettings')).toHaveLength(1);
      await t.settle(1);
      expect(t.client.callsTo('fetchSettings')).toHaveLength(2);
      expect(t.state()).toMatchObject({ status: 'ready', id: 1 });
      expect(t.useSync.getState().phase).toBe('idle');
    });

    it('shares one settings request between stores created while it is in flight', async () => {
      const t = await bootEngine();
      const before = t.client.callsTo('fetchSettings').length;
      t.sync.storage('doshy-a', 'settings', 1);
      t.sync.storage('doshy-b', 'settings', 1);
      t.sync.storage('doshy-c', 'settings', 1);

      await t.settle(0);
      expect(t.client.callsTo('fetchSettings')).toHaveLength(before + 1);
    });
  });

  describe('saving', () => {
    it('writes the local copy at once and sends it once, 0.8 s after the edit', async () => {
      const t = await bootEngine();

      t.edit('v2');
      expect(t.local()).toBe('v2');
      expect(t.meta().dirty).toEqual(['housey-plan']);

      await t.settle(DEBOUNCE_MS - 1);
      expect(t.client.callsTo('savePlan')).toHaveLength(0);
      await t.settle(1);

      expect(t.client.callsTo('savePlan')).toHaveLength(1);
      expect(t.client.callsTo('savePlan')[0].args[0]).toBe(1);
      expect(t.client.callsTo('savePlan')[0].args[1]).toMatchObject({
        plan: planOf('v2'),
        baseRev: 1,
        format: FORMAT,
      });
      expect(t.client.stored(1)).toEqual({ plan: planOf('v2'), rev: 2 });
      expect(t.meta()).toMatchObject({ rev: 2, dirty: [] });
      expect(t.useSync.getState().phase).toBe('saved');
    });

    it('sends one save with the last edit for a burst of edits', async () => {
      const t = await bootEngine();

      t.edit('v2');
      await t.settle(500);
      t.edit('v3');
      await t.settle(500);
      expect(t.client.callsTo('savePlan')).toHaveLength(0);
      await t.settle(300);

      expect(t.client.callsTo('savePlan')).toHaveLength(1);
      expect(t.client.stored(1).plan).toEqual(planOf('v3'));
    });

    it('sends the settings row without the plan before the plan itself', async () => {
      const t = await bootEngine();

      t.edit('v2');
      await t.settle(DEBOUNCE_MS);

      expect(
        t.client.calls.map((c) => c.method).filter((m) => m === 'saveSettings' || m === 'savePlan'),
      ).toEqual(['saveSettings', 'savePlan']);
      expect(t.client.savedSettings['housey-plan.1']).toEqual({
        state: { time: 'dusk' },
        version: FORMAT,
      });
    });

    it('costs nothing when the text did not change', async () => {
      const t = await bootEngine();
      t.edit('v2');
      await t.settle(DEBOUNCE_MS);
      const before = t.client.calls.length;

      t.edit('v2');
      await t.settle(60_000);

      expect(t.client.calls).toHaveLength(before);
      expect(t.meta().dirty).toEqual([]);
    });

    it('sends an edit made while a save is on the way in a second round on top of the new revision', async () => {
      const t = await bootEngine();
      const release = t.client.holdNext('savePlan');

      t.edit('v2');
      await t.settle(DEBOUNCE_MS);
      t.edit('v3');
      release();
      await t.settle(DEBOUNCE_MS);

      expect(t.client.callsTo('savePlan').map((c) => c.args[1])).toMatchObject([
        { baseRev: 1 },
        { baseRev: 2 },
      ]);
      expect(t.client.stored(1)).toEqual({ plan: planOf('v3'), rev: 3 });
      expect(t.meta().dirty).toEqual([]);
    });

    it('sends nothing for a plan whose revision is already the server copy', async () => {
      const t = await bootEngine();

      t.edit('v2');
      await t.settle(DEBOUNCE_MS);
      t.edit('v3');
      t.edit('v2'); // back to what the server holds
      await t.settle(DEBOUNCE_MS);

      expect(t.client.callsTo('savePlan')).toHaveLength(1);
      expect(t.meta().dirty).toEqual([]);
    });
  });

  describe('offline', () => {
    it('keeps the edit, says offline and tries again after 1 s, 2 s and 4 s', async () => {
      const t = await bootEngine({
        before: (client, { NetError }) => {
          for (let i = 0; i < 3; i++) client.failNext('saveSettings', new NetError('down'));
        },
      });

      t.edit('v2');
      await t.settle(DEBOUNCE_MS);
      expect(t.client.callsTo('saveSettings')).toHaveLength(1);
      expect(t.useSync.getState().phase).toBe('offline');
      expect(t.local()).toBe('v2');

      await t.settle(999);
      expect(t.client.callsTo('saveSettings')).toHaveLength(1);
      await t.settle(1); // 1 s after the first failure
      expect(t.client.callsTo('saveSettings')).toHaveLength(2);

      await t.settle(1999);
      expect(t.client.callsTo('saveSettings')).toHaveLength(2);
      await t.settle(1); // 2 s after the second
      expect(t.client.callsTo('saveSettings')).toHaveLength(3);

      await t.settle(3999);
      expect(t.client.callsTo('saveSettings')).toHaveLength(3);
      await t.settle(1); // 4 s after the third, which works
      expect(t.client.callsTo('saveSettings')).toHaveLength(4);
      expect(t.client.stored(1)).toEqual({ plan: planOf('v2'), rev: 2 });
      expect(t.useSync.getState().phase).toBe('saved');
      expect(t.meta().dirty).toEqual([]);
    });

    it('starts the wait over after a success', async () => {
      const t = await bootEngine({
        before: (client, { NetError }) => client.failNext('saveSettings', new NetError('down')),
      });
      t.edit('v2');
      await t.settle(DEBOUNCE_MS + 1000);
      expect(t.useSync.getState().phase).toBe('saved');

      t.client.failNext(
        'saveSettings',
        new (await import('@/core/services/db/db-http.utils')).NetError('down'),
      );
      t.edit('v3');
      await t.settle(DEBOUNCE_MS);
      const attempts = t.client.callsTo('saveSettings').length;
      await t.settle(999);
      expect(t.client.callsTo('saveSettings')).toHaveLength(attempts);
      await t.settle(1);
      expect(t.client.callsTo('saveSettings')).toHaveLength(attempts + 1);
    });

    it('tries at once when the browser comes back online', async () => {
      const t = await bootEngine({
        before: (client, { NetError }) => client.failNext('saveSettings', new NetError('down')),
      });
      t.edit('v2');
      await t.settle(DEBOUNCE_MS);
      expect(t.useSync.getState().phase).toBe('offline');

      t.browser.fire('online');
      await t.settle(0);

      expect(t.client.stored(1).rev).toBe(2);
      expect(t.useSync.getState().phase).toBe('saved');
      await t.settle(60_000);
      expect(t.client.callsTo('savePlan')).toHaveLength(1);
    });

    it('does not try again after a refusal the server gave on purpose, and keeps the edit', async () => {
      const t = await bootEngine({
        before: (client, { ApiError }) =>
          client.failNext('savePlan', new ApiError(413, 'too_big', 'This plan is too large.')),
      });

      t.edit('v2');
      await t.settle(DEBOUNCE_MS);
      await t.settle(120_000);

      expect(t.client.callsTo('savePlan')).toHaveLength(1);
      expect(t.useSync.getState()).toMatchObject({
        phase: 'error',
        message: 'This plan is too large.',
      });
      expect(t.local()).toBe('v2');
      expect(t.meta().dirty).toEqual(['housey-plan']);
    });
  });

  describe('a conflict', () => {
    /** Another device saved first; this device has an edit on the old revision. */
    async function conflicted() {
      const t = await bootEngine();
      t.client.serverEdit(1, planOf('theirs'));
      t.edit('mine');
      await t.settle(DEBOUNCE_MS);
      return t;
    }

    it('stops sending and offers the choice, keeping the edit on screen', async () => {
      const t = await conflicted();

      expect(t.client.callsTo('savePlan')).toHaveLength(1);
      expect(t.useSync.getState().conflict).not.toBeNull();
      expect(t.useSync.getState().phase).toBe('idle');

      t.edit('mine-2');
      await t.settle(60_000);
      expect(t.client.callsTo('savePlan')).toHaveLength(1);
      expect(t.local()).toBe('mine-2');
      expect(t.client.stored(1)).toEqual({ plan: planOf('theirs'), rev: 2 });
    });

    it("'mine' saves this device's plan over the server's, which the server keeps as a version", async () => {
      const t = await conflicted();

      await t.sync.resolveConflict('mine');

      expect(t.client.callsTo('savePlan').at(-1)?.args[1]).toMatchObject({
        baseRev: 2,
        overwrite: true,
        plan: planOf('mine'),
      });
      expect(t.client.stored(1)).toEqual({ plan: planOf('mine'), rev: 3 });
      expect(t.client.versionsOf(1).map((v) => v.label)).toEqual(['Before overwrite']);
      expect(t.useSync.getState()).toMatchObject({ conflict: null, phase: 'saved' });
      expect(t.meta()).toMatchObject({ rev: 3, dirty: [] });

      t.edit('mine-3');
      await t.settle(DEBOUNCE_MS);
      expect(t.client.callsTo('savePlan').at(-1)?.args[1]).toMatchObject({ baseRev: 3 });
    });

    it("'server' takes the server's plan and keeps this device's plan, here and as a saved version", async () => {
      const t = await conflicted();

      await t.sync.resolveConflict('server');
      await t.settle(0);

      expect(t.local()).toBe('theirs');
      expect(t.rehydrations()).toBe(1);
      expect(t.useSync.getState().conflict).toBeNull();
      expect(t.meta()).toMatchObject({ rev: 2, dirty: [] });
      const [kept] = t.sync.stashEntries();
      expect(kept.reason).toBe('before loading');
      expect(markerOf(t.browser.ls.get(`housey-plan-before-load-${kept.slot}`))).toBe('mine');
      expect(t.useSync.getState().stash?.reason).toBe('before loading');
      const [saved] = t.client.callsTo('saveVersion');
      expect(saved.args[0]).toBe(1);
      expect(saved.args[1]).toMatch(/^This device, before loading/);
      expect(saved.args[2]).toMatchObject({ plan: planOf('mine') });
      expect(t.client.stored(1)).toEqual({ plan: planOf('theirs'), rev: 2 });

      t.edit('after');
      await t.settle(DEBOUNCE_MS);
      expect(t.client.callsTo('savePlan').at(-1)?.args[1]).toMatchObject({
        baseRev: 2,
        plan: planOf('after'),
      });
    });

    it('can bring the kept plan back and saves it over the server plan', async () => {
      const t = await conflicted();
      await t.sync.resolveConflict('server');
      const [kept] = t.sync.stashEntries();

      t.sync.restoreStash(kept);
      await t.settle(0);

      expect(t.local()).toBe('mine');
      expect(t.client.callsTo('savePlan').at(-1)?.args[1]).toMatchObject({
        baseRev: 2,
        overwrite: true,
        plan: planOf('mine'),
      });
      expect(t.client.stored(1)).toEqual({ plan: planOf('mine'), rev: 3 });
      expect(t.sync.stashEntries().map((e) => e.reason)).toContain(
        'before restoring an earlier version',
      );
    });

    it('does nothing when no choice is waiting', async () => {
      const t = await bootEngine();
      const before = t.client.calls.length;

      await t.sync.resolveConflict('mine');
      await t.sync.resolveConflict('server');

      expect(t.client.calls).toHaveLength(before);
      expect(t.local()).toBe('home');
    });
  });

  describe('polling for another device', () => {
    it("takes another device's change when nothing is unsent, keeping the plan it replaces", async () => {
      const t = await bootEngine();
      t.client.serverEdit(1, planOf('theirs'));

      t.browser.polls[0]();
      await t.settle(0);

      expect(t.local()).toBe('theirs');
      expect(t.rehydrations()).toBe(1);
      expect(t.sync.stashEntries().map((e) => e.reason)).toEqual([
        "before taking another device's change",
      ]);
      expect(t.useSync.getState().stash).toBeNull(); // a quiet keep: no banner
      expect(t.client.callsTo('savePlan')).toHaveLength(0);

      t.edit('mine-after');
      await t.settle(DEBOUNCE_MS);
      expect(t.client.callsTo('savePlan')[0].args[1]).toMatchObject({ baseRev: 2 }); // on top of the revision just taken
    });

    it('asks the user instead when this device has an unsent edit on top of the old revision', async () => {
      const t = await bootEngine();
      t.edit('mine');
      t.client.serverEdit(1, planOf('theirs'));

      t.browser.polls[0]();
      await t.settle(0);

      expect(t.useSync.getState().conflict).not.toBeNull();
      expect(t.local()).toBe('mine');
      await t.settle(DEBOUNCE_MS);
      expect(t.client.callsTo('savePlan')).toHaveLength(0);
    });

    it('reads no plan when nothing changed anywhere', async () => {
      const t = await bootEngine();
      const reads = t.client.callsTo('fetchPlan').length;

      t.browser.polls[0]();
      await t.settle(0);
      t.browser.polls[0]();
      await t.settle(0);

      expect(t.client.callsTo('fetchPlan')).toHaveLength(reads);
      expect(t.client.callsTo('fetchDashboardsIfChanged')).toHaveLength(2);
      expect(t.client.callsTo('fetchDashboardsIfChanged')[1].args[0]).toMatch(/^W\//); // the second poll sends the ETag of the first answer
    });

    it('does not ask the server while the page is hidden', async () => {
      const t = await bootEngine();
      vi.stubGlobal('document', { visibilityState: 'hidden', addEventListener: () => undefined });

      t.browser.polls[0]();
      await t.settle(0);

      expect(t.client.callsTo('fetchDashboardsIfChanged')).toHaveLength(0);
    });

    it('moves to the home plan and keeps its copy when the plan on screen was deleted elsewhere', async () => {
      const t = await bootEngine({ more: [{ name: 'Garden', plan: planOf('garden') }] });
      await t.sync.switchPlanTo(2);
      t.edit('garden-2'); // not sent yet
      t.client.serverDelete(2);

      t.browser.polls[0]();
      await t.settle(0);

      expect(t.sync.activePlanId()).toBe(1);
      expect(t.local()).toBe('home');
      expect(t.state()).toMatchObject({ id: 1, notice: 'plan-removed' });
      expect(t.client.callsTo('saveVersion')[0].args[1]).toMatch(
        /^This device, plan deleted on another device/,
      );
      expect(t.client.callsTo('saveVersion')[0].args[2]).toMatchObject({
        plan: planOf('garden-2'),
      });
    });
  });

  describe('flushNow', () => {
    it('sends nothing and returns when nothing is unsaved', async () => {
      const t = await bootEngine();
      const before = t.client.calls.length;

      await expect(t.sync.flushNow()).resolves.toBeUndefined();

      expect(t.client.calls).toHaveLength(before);
    });

    it('sends the unsaved edit now, without waiting for the pause, and nothing twice', async () => {
      const t = await bootEngine();
      t.edit('v2');

      await t.sync.flushNow();

      expect(t.client.stored(1)).toEqual({ plan: planOf('v2'), rev: 2 });
      await t.settle(60_000);
      expect(t.client.callsTo('savePlan')).toHaveLength(1);
    });

    it('never throws: a refusal shows as a problem and the edit stays on this device', async () => {
      const t = await bootEngine({
        before: (client, { ApiError }) =>
          client.failNext('savePlan', new ApiError(400, 'bad_request', 'That is not a plan.')),
      });
      t.edit('v2');

      await expect(t.sync.flushNow()).resolves.toBeUndefined();

      expect(t.useSync.getState()).toMatchObject({
        phase: 'error',
        message: 'That is not a plan.',
      });
      expect(t.meta().dirty).toEqual(['housey-plan']);
    });

    it('never throws when the server cannot be reached, and tries again later', async () => {
      const t = await bootEngine({
        before: (client, { NetError }) => client.failNext('saveSettings', new NetError('down')),
      });
      t.edit('v2');

      await expect(t.sync.flushNow()).resolves.toBeUndefined();
      expect(t.useSync.getState().phase).toBe('offline');
      await t.settle(1000);

      expect(t.client.stored(1).rev).toBe(2);
    });
  });

  describe('switching plans', () => {
    const garden = { name: 'Garden', plan: planOf('garden') };

    it('shows the other plan with its own settings row, and sends later edits to that plan only', async () => {
      const t = await bootEngine({ more: [garden] });
      t.client.serverSetting('housey-plan.2', { state: { time: 'noon' }, version: FORMAT });

      await t.sync.switchPlanTo(2);

      expect(t.sync.activePlanId()).toBe(2);
      expect(t.local()).toBe('garden');
      expect(JSON.parse(t.browser.ls.get('housey-plan') ?? '{}').state.time).toBe('noon');
      expect(t.browser.ls.get('housey-active-plan')).toBe('2');
      expect(t.meta()).toMatchObject({ planId: 2, rev: 1 });
      expect(t.rehydrations()).toBe(1);
      expect(t.state().status).toBe('ready');

      t.edit('garden-2', 0, { time: 'night' });
      await t.settle(DEBOUNCE_MS);
      expect(t.client.callsTo('savePlan')[0].args[0]).toBe(2);
      expect(t.client.stored(1)).toEqual({ plan: planOf('home'), rev: 1 });
      expect(t.client.savedSettings['housey-plan.2']).toEqual({
        state: { time: 'night' },
        version: FORMAT,
      });
      expect(t.client.savedSettings['housey-plan.1']).toEqual({
        state: { time: 'dusk' },
        version: FORMAT,
      });
    });

    it('sends the unsaved edit first and then switches', async () => {
      const t = await bootEngine({ more: [garden] });
      t.edit('home-2');

      await t.sync.switchPlanTo(2);

      expect(t.client.stored(1)).toEqual({ plan: planOf('home-2'), rev: 2 });
      expect(t.local()).toBe('garden');
    });

    it('is refused while an edit cannot be sent, and nothing moves', async () => {
      const t = await bootEngine({
        more: [garden],
        before: (client, { NetError }) => {
          for (let i = 0; i < 3; i++) client.failNext('saveSettings', new NetError('down'));
        },
      });
      t.edit('home-2');

      await expect(t.sync.switchPlanTo(2)).rejects.toBeInstanceOf(t.SwitchRefused);

      expect(t.sync.activePlanId()).toBe(1);
      expect(t.local()).toBe('home-2');
      expect(t.state().status).toBe('ready');
    });

    it('says the plan is gone with a 404 and stays where it is', async () => {
      const t = await bootEngine();

      await expect(t.sync.switchPlanTo(99)).rejects.toMatchObject({
        status: 404,
        code: 'not_found',
      });

      expect(t.sync.activePlanId()).toBe(1);
      expect(t.local()).toBe('home');
      expect(t.state().status).toBe('ready');
    });

    it('does nothing when asked for the plan already on screen', async () => {
      const t = await bootEngine();
      const before = t.client.calls.length;

      await t.sync.switchPlanTo(1);

      expect(t.client.calls).toHaveLength(before);
      expect(t.rehydrations()).toBe(0);
    });

    it('starts a plan that has no drawing yet empty', async () => {
      const t = await bootEngine({ more: [{ name: 'Blank' }] });

      await t.sync.switchPlanTo(2);

      expect(t.client.stored(2).rev).toBe(1);
      expect(JSON.parse(t.browser.ls.get('housey-plan') ?? '{}').state.plan).toEqual({
        walls: [],
        openings: [],
        rooms: [],
        items: [],
      });
    });
  });

  describe('a page that is going away', () => {
    it('sends the unsaved edit without waiting for the pause', async () => {
      const t = await bootEngine();
      t.edit('v2');

      t.browser.fire('pagehide');
      await t.settle(0);

      expect(t.client.callsTo('savePlan')).toHaveLength(1);
      expect(t.client.callsTo('savePlan')[0].args[2]).toBe(true); // keepalive: it outlives the page
      expect(t.client.stored(1).rev).toBe(2);
    });

    it('leaves a plan too big for a page-hide request in the local copy for the next start', async () => {
      const t = await bootEngine();
      t.edit('big', 2_000); // far over what a page-hide request may carry

      t.browser.fire('pagehide');
      await t.settle(0);

      expect(t.client.callsTo('savePlan')).toHaveLength(0);
      expect(t.meta().dirty).toEqual(['housey-plan']);
    });
  });
});
