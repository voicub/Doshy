import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';

const h = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const model = {
    states: {} as Record<string, unknown>,
    plan: { items: [] as { id: string; entity: string }[] },
    refreshStates: vi.fn(async () => undefined),
  };
  return {
    listeners,
    model,
    home: { value: 'main' as string | null },
    setState: vi.fn(),
    pulseItem: vi.fn(),
  };
});

vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: {
    getState: () => h.model,
    subscribe: (fn: () => void) => {
      h.listeners.add(fn);
      return () => h.listeners.delete(fn);
    },
  },
}));
vi.mock('@/features/alerts/application/inbox.store', () => ({
  useInbox: { setState: h.setState },
}));
vi.mock('@/features/devices/application/item-focus.store', () => ({
  useItemFocus: { getState: () => ({ pulseItem: h.pulseItem }) },
}));
vi.mock('@/core/services/home-assistant/ha-home.utils', () => ({
  currentHome: () => h.home.value,
}));

const state = (entity_id: string, on: string, name?: string): HAState => ({
  entity_id,
  state: on,
  attributes: name ? { friendly_name: name } : {},
});
const poll = (states: Record<string, HAState>) => {
  h.model.states = states;
  h.listeners.forEach((fn) => fn());
};

describe('watchAssistChanges', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    h.listeners.clear();
    h.home.value = 'main';
    h.model.plan = {
      items: [
        { id: 'item-hall', entity: 'light.hall' },
        { id: 'item-kitchen', entity: 'light.kitchen' },
      ],
    };
  });
  afterEach(() => vi.useRealTimers());

  const watch = async (before: Record<string, HAState>) => {
    h.model.states = before;
    const { watchAssistChanges } = await import('@/features/assist/application/assist-watch.utils');
    watchAssistChanges('main', before);
  };

  it('asks for a fresh poll and does nothing while nothing differs', async () => {
    const before = { 'light.hall': state('light.hall', 'off', 'Hall light') };
    await watch(before);
    expect(h.model.refreshStates).toHaveBeenCalledTimes(1);
    poll(before);
    expect(h.setState).not.toHaveBeenCalled();
  });

  it('names the devices that changed in a toast and pulses them on the model, staggered', async () => {
    const before = {
      'light.hall': state('light.hall', 'off', 'Hall light'),
      'light.kitchen': state('light.kitchen', 'off'),
    };
    await watch(before);
    poll({
      'light.hall': state('light.hall', 'on', 'Hall light'),
      'light.kitchen': state('light.kitchen', 'on'),
    });
    const toast = h.setState.mock.calls[0][0].toast;
    expect(toast).toMatchObject({
      title: 'Home Assistant Assist',
      message: 'Home Assistant changed: Hall light, light.kitchen',
    });
    expect(h.pulseItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(h.pulseItem.mock.calls).toEqual([['item-hall']]);
    vi.advanceTimersByTime(1600);
    expect(h.pulseItem.mock.calls).toEqual([['item-hall'], ['item-kitchen']]);
  });

  it('reports a device once and lists everything seen so far when another changes later', async () => {
    const before = {
      'light.hall': state('light.hall', 'off', 'Hall light'),
      'light.kitchen': state('light.kitchen', 'off', 'Kitchen'),
    };
    await watch(before);
    poll({ ...before, 'light.hall': state('light.hall', 'on', 'Hall light') });
    poll({ ...before, 'light.hall': state('light.hall', 'on', 'Hall light') });
    expect(h.setState).toHaveBeenCalledTimes(1);
    poll({
      'light.hall': state('light.hall', 'on', 'Hall light'),
      'light.kitchen': state('light.kitchen', 'on', 'Kitchen'),
    });
    expect(h.setState.mock.calls[1][0].toast.message).toBe(
      'Home Assistant changed: Hall light, Kitchen',
    );
  });

  it('stops after 10 seconds', async () => {
    const before = { 'light.hall': state('light.hall', 'off') };
    await watch(before);
    vi.advanceTimersByTime(10_000);
    expect(h.listeners.size).toBe(0);
  });

  it('stops and says nothing once the home on screen is another one', async () => {
    const before = { 'light.hall': state('light.hall', 'off') };
    await watch(before);
    h.home.value = 'upstairs';
    poll({ 'light.hall': state('light.hall', 'on') });
    expect(h.setState).not.toHaveBeenCalled();
    expect(h.listeners.size).toBe(0);
  });

  it('does not pulse a device when the home changed before its turn', async () => {
    const before = {
      'light.hall': state('light.hall', 'off'),
      'light.kitchen': state('light.kitchen', 'off'),
    };
    await watch(before);
    poll({
      'light.hall': state('light.hall', 'on'),
      'light.kitchen': state('light.kitchen', 'on'),
    });
    vi.advanceTimersByTime(1);
    h.home.value = 'upstairs';
    vi.advanceTimersByTime(1600);
    expect(h.pulseItem.mock.calls).toEqual([['item-hall']]);
  });
});
