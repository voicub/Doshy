import { describe, expect, it, vi } from 'vitest';
import { stubDbStorage } from './stub-storage.harness';

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const data = stubDbStorage(initial);
  const heat = await import('@/features/live/application/heatmap.store');
  const { useLiveLayer } = await import('@/features/live/application/live-layer.store');
  return { data, useLiveLayer, ...heat };
}

describe('useHeatMap', () => {
  it('starts with no map and the colour-blind safe palette', async () => {
    const { useHeatMap } = await load();
    expect(useHeatMap.getState()).toMatchObject({ metric: 'off', palette: 'viridis' });
  });

  it('stores the choice under the name saved settings already use', async () => {
    const { data, useHeatMap } = await load();
    useHeatMap.getState().setMetric('co2');
    useHeatMap.getState().setPalette('turbo');
    const saved = JSON.parse(data.get('housey-heatmap') ?? '{}');
    expect(saved.state).toEqual({ metric: 'co2', palette: 'turbo' });
  });

  it('restores a saved map and repairs a stale or hand edited value', async () => {
    const good = JSON.stringify({ state: { metric: 'noise', palette: 'diverging' }, version: 0 });
    expect((await load({ 'housey-heatmap': good })).useHeatMap.getState()).toMatchObject({
      metric: 'noise',
      palette: 'diverging',
    });
    const stale = JSON.stringify({ state: { metric: 'pressure', palette: 'sepia' }, version: 0 });
    expect((await load({ 'housey-heatmap': stale })).useHeatMap.getState()).toMatchObject({
      metric: 'off',
      palette: 'viridis',
    });
  });
});

describe('showHeat', () => {
  it.each(['heat', 'humidity'] as const)(
    'turns the older %s room tint off when a map is chosen: one picture at a time',
    async (layer) => {
      const { showHeat, useHeatMap, useLiveLayer } = await load();
      useLiveLayer.getState().setLayer(layer);
      showHeat('temperature');
      expect(useLiveLayer.getState().layer).toBe('off');
      expect(useHeatMap.getState().metric).toBe('temperature');
    },
  );

  it('leaves the other layers alone', async () => {
    const { showHeat, useHeatMap, useLiveLayer } = await load();
    useLiveLayer.getState().setLayer('power');
    showHeat('light');
    expect(useLiveLayer.getState().layer).toBe('power');
    expect(useHeatMap.getState().metric).toBe('light');
  });

  it('switching the map off does not touch the tint', async () => {
    const { showHeat, useHeatMap, useLiveLayer } = await load();
    useLiveLayer.getState().setLayer('humidity');
    showHeat('off');
    expect(useLiveLayer.getState().layer).toBe('humidity');
    expect(useHeatMap.getState().metric).toBe('off');
  });
});
