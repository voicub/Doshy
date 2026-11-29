import { describe, expect, it, vi } from 'vitest';
import { stubDbStorage } from './stub-storage.harness';

async function load(initial?: Record<string, string>) {
  vi.resetModules();
  const data = stubDbStorage(initial);
  const { useLiveLayer } = await import('@/features/live/application/live-layer.store');
  const { LIVE_LAYERS } = await import('@/features/live/application/live-layer.store');
  return { data, useLiveLayer, LIVE_LAYERS };
}

describe('useLiveLayer', () => {
  it('starts with no layer over the rooms', async () => {
    const { useLiveLayer } = await load();
    expect(useLiveLayer.getState().layer).toBe('off');
  });

  it('cycles through every layer in order and wraps back to off', async () => {
    const { useLiveLayer, LIVE_LAYERS } = await load();
    const seen: string[] = [];
    for (let i = 0; i < LIVE_LAYERS.length; i++) {
      useLiveLayer.getState().cycleLayer();
      seen.push(useLiveLayer.getState().layer);
    }
    expect(seen).toEqual(['heat', 'humidity', 'presence', 'power', 'pipes', 'off']);
  });

  it('stores only the layer, under the name saved settings already use', async () => {
    const { data, useLiveLayer } = await load();
    useLiveLayer.getState().setLayer('power');
    const saved = JSON.parse(data.get('housey-live-layer') ?? '{}');
    expect(saved.state).toEqual({ layer: 'power' });
  });

  it('restores a saved layer', async () => {
    const stored = JSON.stringify({ state: { layer: 'pipes' }, version: 0 });
    const { useLiveLayer } = await load({ 'housey-live-layer': stored });
    expect(useLiveLayer.getState().layer).toBe('pipes');
  });

  it.each([
    ['an unknown layer', { layer: 'rainbow' }],
    ['a layer of the wrong type', { layer: 4 }],
    ['no layer', {}],
  ])('falls back to off for %s in the saved value', async (_name, state) => {
    const stored = JSON.stringify({ state, version: 0 });
    const { useLiveLayer } = await load({ 'housey-live-layer': stored });
    expect(useLiveLayer.getState().layer).toBe('off');
  });
});
