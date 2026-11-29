import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';
import { FakePlanSync } from '@test/features/plans/domain/plan-sync.service.fake';
import { FakePlansClient } from '@test/features/plans/domain/plans.http.repository.fake';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import * as ui from '@/features/plans/application/plan-ui.store';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

/** `useEffect` runs its effect at once and keeps the cleanup, so the hook can be called without rendering. */
const effects = vi.hoisted(() => ({ cleanups: [] as (() => void)[] }));
vi.mock('react', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (cleanup) effects.cleanups.push(cleanup);
  },
}));

const drawing = makePlan({ walls: [makeWall()] });

async function load() {
  useActivePlan.setState(useActivePlan.getInitialState(), true);
  ui.usePlanUi.setState(ui.usePlanUi.getInitialState(), true);
  const client = bindFake(
    PLANS_TYPES.PlansClient,
    new FakePlansClient({
      plans: [
        { name: 'Home', plan: drawing },
        { name: 'Garage', plan: drawing },
      ],
    }),
  );
  const sync = bindFake(PLANS_TYPES.PlanSync, new FakePlanSync(client));
  await sync.ready();
  vi.stubGlobal('window', {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  }); // `say` uses window timers
  return { sync, useActivePlan, ...ui };
}

describe('plan UI', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    effects.cleanups.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    resetFakes();
  });

  describe('problemText', () => {
    it('explains unsaved changes in plain words', async () => {
      const { problemText } = await load();
      expect(problemText({ code: 'unsaved', message: 'raw' })).toMatch(/stayed on this plan/);
    });

    it('passes any other message through', async () => {
      const { problemText } = await load();
      expect(problemText({ code: 'net', message: 'Offline' })).toBe('Offline');
    });
  });

  describe('say', () => {
    it('shows the message and clears it after four seconds', async () => {
      const { say, usePlanUi } = await load();
      say('Saved');
      expect(usePlanUi.getState().message).toBe('Saved');
      vi.advanceTimersByTime(3999);
      expect(usePlanUi.getState().message).toBe('Saved');
      vi.advanceTimersByTime(1);
      expect(usePlanUi.getState().message).toBeNull();
    });

    it('a newer message restarts the clock instead of being cut short by the old one', async () => {
      const { say, usePlanUi } = await load();
      say('first');
      vi.advanceTimersByTime(3000);
      say('second');
      vi.advanceTimersByTime(3000);
      expect(usePlanUi.getState().message).toBe('second');
      vi.advanceTimersByTime(1000);
      expect(usePlanUi.getState().message).toBeNull();
    });
  });

  describe('goToPlan', () => {
    it('resolves true and leaves nothing to retry when the plan is shown', async () => {
      const { goToPlan, usePlanUi, sync } = await load();
      expect(await goToPlan(2)).toBe(true);
      expect(usePlanUi.getState().retry).toBeNull();
      expect(sync.activePlanId()).toBe(2);
    });

    it('resolves false and offers Try again when the switch throws', async () => {
      const { goToPlan, usePlanUi, sync, useActivePlan } = await load();
      sync.failNext('switchPlanTo', new Error('offline'));
      expect(await goToPlan(2)).toBe(false);
      expect(usePlanUi.getState().retry).toBeTypeOf('function');
      expect(useActivePlan.getState().error).not.toBeNull(); // the reason is for the notices, not for goToPlan
    });

    it('Try again repeats the switch and clears itself when it works', async () => {
      const { goToPlan, usePlanUi, sync } = await load();
      sync.failNext('switchPlanTo', new Error('offline'));
      await goToPlan(2);
      usePlanUi.getState().retry?.();
      await vi.waitFor(() => expect(sync.activePlanId()).toBe(2));
      await vi.waitFor(() => expect(usePlanUi.getState().retry).toBeNull());
    });
  });

  describe('useShowsErrors', () => {
    it('counts the open plan lists and uncounts them when they close', async () => {
      const { useShowsErrors, usePlanUi } = await load();
      useShowsErrors();
      useShowsErrors();
      expect(usePlanUi.getState().lists).toBe(2);
      effects.cleanups.pop()?.();
      expect(usePlanUi.getState().lists).toBe(1);
      effects.cleanups.pop()?.();
      expect(usePlanUi.getState().lists).toBe(0);
    });
  });

  describe('copyPlanLink', () => {
    const page = () =>
      vi.stubGlobal('location', { href: 'https://home.local/?x=1', search: '?x=1' });

    it('says the link is copied, naming the plan on screen', async () => {
      const { copyPlanLink, usePlanUi } = await load();
      const writeText = vi.fn(async () => undefined);
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      page();
      await copyPlanLink(1);
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('home.local'));
      expect(usePlanUi.getState().message).toMatch(/^Link copied for Home\./);
    });

    it('shows the link to copy by hand when copying is not possible', async () => {
      const { copyPlanLink, usePlanUi } = await load();
      vi.stubGlobal('navigator', {});
      vi.stubGlobal('document', {
        createElement: () => ({
          setAttribute: () => undefined,
          select: () => undefined,
          remove: () => undefined,
          style: {},
        }),
        body: { append: () => undefined },
        execCommand: () => false,
      });
      page();
      await copyPlanLink(1);
      expect(usePlanUi.getState().message).toMatch(/^Copy this link: https:\/\/home\.local/);
    });
  });
});
