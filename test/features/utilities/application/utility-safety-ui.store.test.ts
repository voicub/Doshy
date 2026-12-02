import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShutoffTarget } from '@/features/utilities/domain/utilities-shutoff.utils';

const world = vi.hoisted(() => ({ home: 'home-a' as string | null }));
vi.mock('@/features/plans/application/active-plan.store', async () => {
  const { create } = await import('zustand');
  return { useActivePlan: create(() => ({ id: 7, status: 'ready' })) };
});
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({ currentHome: () => world.home }));

const target: ShutoffTarget = { medium: 'water', alert: 'leak', itemId: 'sensor' };

async function load() {
  vi.resetModules();
  const { useActivePlan } = await import('@/features/plans/application/active-plan.store');
  const store = await import('@/features/utilities/application/utility-safety-ui.store');
  return { useActivePlan, ...store };
}

describe('the shut-off review request', () => {
  beforeEach(() => {
    world.home = 'home-a';
  });

  it('opens a review on the home and plan that are on screen', async () => {
    const { openShutoff, useUtilitySafety } = await load();

    openShutoff(target);

    expect(useUtilitySafety.getState().request).toEqual({ target, home: 'home-a', planId: 7 });
  });

  it('a preview only highlights: it never opens a review or a request', async () => {
    const { previewShutoff, useUtilitySafety } = await load();

    previewShutoff(target);

    expect(useUtilitySafety.getState().preview).toEqual(target);
    expect(useUtilitySafety.getState().request).toBeNull();
    previewShutoff(null);
    expect(useUtilitySafety.getState().preview).toBeNull();
  });

  it('does not open before the plan is loaded', async () => {
    const { openShutoff, useUtilitySafety, useActivePlan } = await load();
    useActivePlan.setState({ status: 'loading' } as never, false);

    openShutoff(target);

    expect(useUtilitySafety.getState().request).toBeNull();
  });

  it('does not open on a guest page', async () => {
    vi.stubGlobal('location', { pathname: '/view/abcdefghijklmnopqrstuv' });
    const { openShutoff, useUtilitySafety } = await load();

    openShutoff(target);

    expect(useUtilitySafety.getState().request).toBeNull();
  });

  it('closing forgets the review', async () => {
    const { openShutoff, closeShutoff, useUtilitySafety } = await load();
    openShutoff(target);

    closeShutoff();

    expect(useUtilitySafety.getState().request).toBeNull();
  });

  it('asking for a review from a card only sends the event, it never opens or operates anything', async () => {
    const events = new EventTarget();
    vi.stubGlobal('document', events);
    const heard: unknown[] = [];
    events.addEventListener('housey:shutoff', (e) => heard.push((e as CustomEvent).detail));
    const { suggestShutoff, useUtilitySafety } = await load();

    suggestShutoff('sensor.water_night');

    expect(heard).toEqual([{ sensorOrRoom: 'sensor.water_night' }]);
    expect(useUtilitySafety.getState().request).toBeNull();
  });
});
