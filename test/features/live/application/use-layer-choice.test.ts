import { describe, expect, it, vi } from 'vitest';
import { stubDbStorage } from './stub-storage.harness';
import type { OverlayGroup } from '@/features/time-machine/application/overlay-layer.registry';

const Nothing = () => null;
const LAYERS: [string, OverlayGroup][] = [
  ['circuits', 'infrastructure'],
  ['wifi', 'analysis'],
  ['heat-leaks', 'infrastructure'],
];

/** The three stores the Layers sheet switches as one, on a stubbed database and a plan with id 7 on screen. */
async function load() {
  vi.resetModules();
  stubDbStorage();
  vi.doMock('@/features/plans/application/active-plan.store', async () => {
    const { create } = await import('zustand');
    return { useActivePlan: create<{ id: number | null }>()(() => ({ id: 7 })) };
  });
  const registry = await import('@/features/time-machine/application/overlay-layer.registry');
  for (const [id, group] of LAYERS)
    registry.registerOverlayLayer({ id, label: id, icon: Nothing, group, Scene: Nothing });
  const { useOverlayLayers } =
    await import('@/features/time-machine/application/overlay-layers.store');
  const { useLiveLayer } = await import('@/features/live/application/live-layer.store');
  const { useHeatMap } = await import('@/features/live/application/heatmap.store');
  const choice = await import('@/features/live/application/use-layer-choice');
  const on = () => ({
    live: useLiveLayer.getState().layer,
    heat: useHeatMap.getState().metric,
    overlays: useOverlayLayers.getState().byPlan[7]?.on ?? [],
  });
  return { ...choice, useOverlayLayers, useLiveLayer, useHeatMap, on };
}

describe('chooseLayer', () => {
  it('turns on a registered layer and turns the live layer and the heat map off', async () => {
    const { chooseLayer, useLiveLayer, useHeatMap, on } = await load();
    useLiveLayer.getState().setLayer('power');
    useHeatMap.getState().setMetric('co2');
    chooseLayer('overlay:circuits');
    expect(on()).toEqual({ live: 'off', heat: 'off', overlays: ['circuits'] });
  });

  it('turns on a heat map and clears the live layer and every registered layer', async () => {
    const { chooseLayer, useOverlayLayers, on } = await load();
    useOverlayLayers.getState().toggle(7, 'circuits', 'infrastructure');
    useOverlayLayers.getState().toggle(7, 'heat-leaks', 'infrastructure');
    chooseLayer('heat:temperature');
    expect(on()).toEqual({ live: 'off', heat: 'temperature', overlays: [] });
  });

  it('turns on a live layer and clears the heat map and the registered layers', async () => {
    const { chooseLayer, useOverlayLayers, useHeatMap, on } = await load();
    useOverlayLayers.getState().toggle(7, 'wifi', 'analysis');
    useHeatMap.getState().setMetric('light');
    chooseLayer('live:presence');
    expect(on()).toEqual({ live: 'presence', heat: 'off', overlays: [] });
  });

  it('turns everything off for null and keeps the strength of the layers it turned off', async () => {
    const { chooseLayer, useOverlayLayers, on } = await load();
    useOverlayLayers.getState().setOpacity(7, 'wifi', 0.3);
    chooseLayer('overlay:wifi');
    chooseLayer(null);
    expect(on()).toEqual({ live: 'off', heat: 'off', overlays: [] });
    expect(useOverlayLayers.getState().byPlan[7].opacity).toEqual({ wifi: 0.3 });
  });

  it('writes nothing to a store that already has the right value', async () => {
    const { chooseLayer, useOverlayLayers, useLiveLayer, useHeatMap } = await load();
    const writes = vi.fn();
    for (const s of [useOverlayLayers, useLiveLayer, useHeatMap]) s.subscribe(writes);
    chooseLayer(null);
    expect(writes).not.toHaveBeenCalled();
    chooseLayer('overlay:circuits');
    writes.mockClear();
    chooseLayer('overlay:circuits');
    expect(writes).not.toHaveBeenCalled();
  });
});

describe('cycleLayer (the L key)', () => {
  it('goes through the live layers and replaces what else is on', async () => {
    const { cycleLayer, chooseLayer, on } = await load();
    chooseLayer('overlay:circuits');
    cycleLayer();
    expect(on()).toEqual({ live: 'heat', heat: 'off', overlays: [] });
    for (let i = 0; i < 5; i++) cycleLayer();
    expect(on().live).toBe('off');
  });
});
