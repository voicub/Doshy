import { describe, expect, it, vi } from 'vitest';
import { stubDbStorage } from './stub-storage.harness';

async function load() {
  vi.resetModules();
  stubDbStorage();
  const utils = await import('@/features/live/application/layer-choice.utils');
  const { LIVE_LAYERS } = await import('@/features/live/application/live-layer.store');
  const { HEAT_METRICS } = await import('@/features/live/domain/heatmap.utils');
  return { ...utils, LIVE_LAYERS, HEAT_METRICS };
}

describe('the list of layers the Layers sheet offers', () => {
  it('has a row for every heat map and every live layer, once each, with a plain label and hint', async () => {
    const { STATIC_LAYERS, LIVE_LAYERS, HEAT_METRICS } = await load();
    const keys = STATIC_LAYERS.map((l) => l.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual([
      ...HEAT_METRICS.map((m) => `heat:${m}`),
      ...LIVE_LAYERS.filter((l) => l !== 'off').map((l) => `live:${l}`),
    ]);
    for (const l of STATIC_LAYERS) {
      expect(l.label.length).toBeGreaterThan(0);
      expect(l.hint.length).toBeGreaterThan(0);
      expect(`${l.label} ${l.hint}`).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('puts every row in a section that exists, and the sections in the plan order', async () => {
    const { STATIC_LAYERS, SECTIONS } = await load();
    expect(SECTIONS.map((s) => s.label)).toEqual([
      'Climate',
      'People',
      'Energy and utilities',
      'Analysis',
    ]);
    const ids = new Set(SECTIONS.map((s) => s.id));
    for (const l of STATIC_LAYERS) expect(ids.has(l.section)).toBe(true);
  });

  it('files the registered layers: Wi-Fi under energy, heat leaks under analysis, the rest by their group', async () => {
    const { overlaySection } = await load();
    expect(overlaySection({ id: 'wifi', group: 'analysis' })).toBe('energy');
    expect(overlaySection({ id: 'heat-leaks', group: 'infrastructure' })).toBe('analysis');
    expect(overlaySection({ id: 'circuits', group: 'infrastructure' })).toBe('energy');
    expect(overlaySection({ id: 'overheating', group: 'analysis' })).toBe('analysis');
    expect(overlaySection({ id: 'presence-sensors', group: 'people' })).toBe('people');
    expect(overlaySection({ id: 'anything-new', group: 'infrastructure' })).toBe('energy');
  });

  it('reads a key back into its kind and id', async () => {
    const { parseLayerKey, overlayKey } = await load();
    expect(parseLayerKey('heat:co2')).toEqual({ kind: 'heat', id: 'co2' });
    expect(parseLayerKey('live:power')).toEqual({ kind: 'live', id: 'power' });
    expect(parseLayerKey(overlayKey('heat-leaks'))).toEqual({ kind: 'overlay', id: 'heat-leaks' });
  });
});
