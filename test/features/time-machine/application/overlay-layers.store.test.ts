import { describe, expect, it, vi } from 'vitest';
import { stubDbStorage } from '@test/features/live/application/stub-storage.harness';
import type { OverlayGroup } from '@/features/time-machine/application/overlay-layer.registry';

const Nothing = () => null;

async function load(initial?: Record<string, string>, layers: [string, OverlayGroup][] = []) {
  vi.resetModules();
  const data = stubDbStorage(initial);
  vi.doMock('@/features/plans/application/active-plan.store', async () => {
    const { create } = await import('zustand');
    return { useActivePlan: create<{ id: number | null }>()(() => ({ id: 7 })) };
  });
  const registry = await import('@/features/time-machine/application/overlay-layer.registry');
  for (const [id, group] of layers)
    registry.registerOverlayLayer({ id, label: id, icon: Nothing, group, Scene: Nothing });
  const store = await import('@/features/time-machine/application/overlay-layers.store');
  return { data, ...store };
}

const LAYERS: [string, OverlayGroup][] = [
  ['temperature', 'analysis'],
  ['solar-gain', 'analysis'],
  ['circuits', 'infrastructure'],
  ['wifi', 'infrastructure'],
];

describe('overlay layer choices', () => {
  it('turns a layer on and off per plan', async () => {
    const { useOverlayLayers } = await load(undefined, LAYERS);
    const s = () => useOverlayLayers.getState();
    s().toggle(7, 'circuits', 'infrastructure');
    s().toggle(8, 'wifi', 'infrastructure');
    expect(s().byPlan[7].on).toEqual(['circuits']);
    expect(s().byPlan[8].on).toEqual(['wifi']);
    s().toggle(7, 'circuits', 'infrastructure');
    expect(s().byPlan[7].on).toEqual([]);
  });

  it('keeps one analysis layer at a time and lets the hidden layers stack', async () => {
    const { useOverlayLayers } = await load(undefined, LAYERS);
    const s = () => useOverlayLayers.getState();
    s().toggle(7, 'circuits', 'infrastructure');
    s().toggle(7, 'wifi', 'infrastructure');
    s().toggle(7, 'temperature', 'analysis');
    s().toggle(7, 'solar-gain', 'analysis');
    expect(s().byPlan[7].on).toEqual(['circuits', 'wifi', 'solar-gain']);
  });

  it('keeps a strength between 10 and 100 percent', async () => {
    const { useOverlayLayers } = await load();
    const s = () => useOverlayLayers.getState();
    s().setOpacity(7, 'wifi', 5);
    expect(s().byPlan[7].opacity.wifi).toBe(1);
    s().setOpacity(7, 'wifi', -3);
    expect(s().byPlan[7].opacity.wifi).toBe(0.1);
  });

  it('saves under the setting name and restores only well formed entries', async () => {
    const stored = JSON.stringify({
      state: {
        byPlan: {
          '7': {
            on: ['wifi', 'BAD ID', 3],
            opacity: { wifi: 0.5, 'not valid!': 1, circuits: 'x' },
          },
          '9': 'nonsense',
        },
      },
      version: 0,
    });
    const { useOverlayLayers, data } = await load({ 'housey-overlay-layers': stored });
    expect(useOverlayLayers.getState().byPlan).toEqual({
      '7': { on: ['wifi'], opacity: { wifi: 0.5 } },
    });
    useOverlayLayers.getState().clear(7);
    expect(JSON.parse(data.get('housey-overlay-layers') ?? '{}').state.byPlan['7']).toEqual({
      on: [],
      opacity: {},
    });
  });
});

describe('select (the Layers sheet shows one layer at a time)', () => {
  it('turns exactly one layer on, whichever group the others were in, and none for null', async () => {
    const { useOverlayLayers } = await load(undefined, LAYERS);
    const s = () => useOverlayLayers.getState();
    s().toggle(7, 'circuits', 'infrastructure');
    s().toggle(7, 'wifi', 'infrastructure');
    s().select(7, 'temperature');
    expect(s().byPlan[7].on).toEqual(['temperature']);
    s().select(7, null);
    expect(s().byPlan[7].on).toEqual([]);
  });

  it('keeps every strength and leaves other plans alone', async () => {
    const { useOverlayLayers } = await load(undefined, LAYERS);
    const s = () => useOverlayLayers.getState();
    s().setOpacity(7, 'wifi', 0.4);
    s().toggle(8, 'circuits', 'infrastructure');
    s().select(7, 'wifi');
    s().select(7, null);
    expect(s().byPlan[7].opacity).toEqual({ wifi: 0.4 });
    expect(s().byPlan[8].on).toEqual(['circuits']);
  });
});
