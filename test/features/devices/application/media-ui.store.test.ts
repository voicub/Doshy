import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { FakeDeviceActionsService } from '@test/features/devices/application/device-actions.service.fake';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { HAState } from '@/features/devices/domain/ha-state.model';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return { useStore: create<{ states: Record<string, HAState> }>(() => ({ states: {} })) };
});

const player = makeHaState('media_player.tv', 'playing', { volume_level: 0.2 });

async function load() {
  vi.resetModules();
  // the fake patches nothing, so the store is patched the way the real service does
  const { useStore } = await import('@/features/plans/application/plans.store');
  useStore.setState({ states: { [player.entity_id]: player } });
  const actions = bindFake(DEVICES_TYPES.ActionsService, new FakeDeviceActionsService());
  actions.patchState = (id, attrs, state) => {
    useStore.setState((s) => {
      const cur = s.states[id];
      return {
        states: {
          ...s.states,
          [id]: { ...cur, state: state ?? cur.state, attributes: { ...cur.attributes, ...attrs } },
        },
      };
    });
  };
  const mod = await import('@/features/devices/application/media-ui.store');
  return { actions, useStore, ...mod };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout: globalThis.setTimeout });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetFakes();
});

describe('mediaCall', () => {
  it('shows the optimistic change at once and keeps it when Home Assistant accepts', async () => {
    const { actions, useStore, useMediaUi, mediaCall } = await load();
    const ok = await mediaCall(
      'media_player.tv',
      'volume_set',
      { volume_level: 0.8 },
      {
        attrs: { volume_level: 0.8 },
      },
    );
    expect(ok).toBe(true);
    expect(useStore.getState().states['media_player.tv'].attributes.volume_level).toBe(0.8);
    expect(actions.callsTo('runService')[0].args[0]).toEqual({
      domain: 'media_player',
      service: 'volume_set',
      entity_id: 'media_player.tv',
      data: { volume_level: 0.8 },
    });
    expect(useMediaUi.getState().error).toBeNull();
  });

  it('puts the entity back and shows the reason for 6 s when refused', async () => {
    const { actions, useStore, useMediaUi, mediaCall } = await load();
    actions.failNext('runService', 'Player is offline');
    const ok = await mediaCall('media_player.tv', 'media_pause', undefined, { state: 'paused' });
    expect(ok).toBe(false);
    expect(useStore.getState().states['media_player.tv']).toBe(player);
    expect(useMediaUi.getState().error).toBe('Player is offline');
    vi.advanceTimersByTime(5999);
    expect(useMediaUi.getState().error).toBe('Player is offline');
    vi.advanceTimersByTime(1);
    expect(useMediaUi.getState().error).toBeNull();
  });

  it('restarts the 6 s clock when a second refusal arrives', async () => {
    const { actions, useMediaUi, mediaCall } = await load();
    actions.failNext('runService', 'first').failNext('runService', 'second');
    await mediaCall('media_player.tv', 'a');
    vi.advanceTimersByTime(4000);
    await mediaCall('media_player.tv', 'b');
    vi.advanceTimersByTime(4000);
    expect(useMediaUi.getState().error).toBe('second');
    vi.advanceTimersByTime(2000);
    expect(useMediaUi.getState().error).toBeNull();
  });

  it('does not patch anything for an entity it has not got, and still sends the call', async () => {
    const { actions, useStore, mediaCall } = await load();
    const ok = await mediaCall('media_player.ghost', 'media_play', undefined, { state: 'playing' });
    expect(ok).toBe(true);
    expect(actions.callsTo('patchState')).toEqual([]);
    expect(useStore.getState().states['media_player.ghost']).toBeUndefined();
  });
});

describe('useMediaUi panel state', () => {
  it('show opens the panel on a player and clears the error', async () => {
    const { useMediaUi } = await load();
    useMediaUi.setState({ error: 'x' });
    useMediaUi.getState().show('media_player.tv');
    expect(useMediaUi.getState()).toMatchObject({
      open: true,
      focus: 'media_player.tv',
      error: null,
    });
    useMediaUi.getState().show();
    expect(useMediaUi.getState()).toMatchObject({ open: true, focus: null });
  });

  it('toggle flips open and drops focus and error; close shuts everything', async () => {
    const { useMediaUi } = await load();
    useMediaUi.getState().show('media_player.tv');
    useMediaUi.getState().toggle();
    expect(useMediaUi.getState()).toMatchObject({ open: false, focus: null, error: null });
    useMediaUi.getState().toggle();
    expect(useMediaUi.getState().open).toBe(true);
    useMediaUi.setState({ focus: 'media_player.tv', error: 'x' });
    useMediaUi.getState().close();
    expect(useMediaUi.getState()).toMatchObject({ open: false, focus: null, error: null });
  });
});
