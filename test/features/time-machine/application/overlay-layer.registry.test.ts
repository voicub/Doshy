import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { OverlayLayerDef } from '@/features/time-machine/application/overlay-layer.registry';

const Nothing = () => null;
const def = (over: Partial<OverlayLayerDef> & { id: string }): OverlayLayerDef => ({
  label: over.id,
  icon: Nothing,
  group: 'analysis',
  Scene: Nothing,
  ...over,
});

async function load() {
  vi.resetModules();
  return import('@/features/time-machine/application/overlay-layer.registry');
}

describe('overlay layer registry', () => {
  beforeEach(() => vi.resetModules());

  it('lists layers by group (analysis, hidden layers, people) then by label', async () => {
    const r = await load();
    r.registerOverlayLayer(def({ id: 'who', label: 'Who is where', group: 'people' }));
    r.registerOverlayLayer(def({ id: 'wires', label: 'Circuits', group: 'infrastructure' }));
    r.registerOverlayLayer(def({ id: 'temp', label: 'Temperature' }));
    r.registerOverlayLayer(def({ id: 'air', label: 'Airflow' }));
    expect(r.useOverlayRegistry.getState().layers.map((l) => l.id)).toEqual([
      'air',
      'temp',
      'wires',
      'who',
    ]);
  });

  it('registering an id again replaces the layer (hot reload) instead of listing it twice', async () => {
    const r = await load();
    r.registerOverlayLayer(def({ id: 'temp', label: 'Old' }));
    r.registerOverlayLayer(def({ id: 'temp', label: 'New' }));
    const layers = r.useOverlayRegistry.getState().layers;
    expect(layers).toHaveLength(1);
    expect(layers[0].label).toBe('New');
  });

  it('gathers the extra replay entities of every layer without duplicates', async () => {
    const r = await load();
    r.registerOverlayLayer(def({ id: 'a', replayEntities: () => ['sensor.a', 'sensor.shared'] }));
    r.registerOverlayLayer(
      def({ id: 'b', group: 'people', replayEntities: () => ['sensor.shared', 'sensor.b'] }),
    );
    r.registerOverlayLayer(def({ id: 'c', group: 'infrastructure' }));
    expect(r.overlayReplayEntities({} as Plan, {})).toEqual([
      'sensor.a',
      'sensor.shared',
      'sensor.b',
    ]);
  });

  it('gives every tier a default motion that never animates below Detailed', async () => {
    const { DEFAULT_TIER_MODE } = await load();
    expect(DEFAULT_TIER_MODE).toEqual({
      eco: 'static',
      low: 'static',
      medium: 'calm',
      high: 'full',
      ultra: 'full',
    });
  });
});
