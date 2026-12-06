'use client';
import {
  DEFAULT_OPACITY,
  useOverlayLayers,
  usePlanLayers,
} from '@/features/time-machine/application/overlay-layers.store';
import type { OverlayLayerDef } from '@/features/time-machine/application/overlay-layer.registry';
import './overlay-options.css';

/** The Strength slider of a layer that is on and, under it, the layer's own controls (a metric, a comfort band, a day, wind). */
export function OverlayControls({ def, planId }: { def: OverlayLayerDef; planId: number }) {
  const { opacity } = usePlanLayers();
  const setOpacity = useOverlayLayers((s) => s.setOpacity);
  const value = opacity[def.id] ?? DEFAULT_OPACITY;
  return (
    <div className="ovo-body">
      <label className="ovo-strength">
        <span>Strength</span>
        <input
          type="range"
          min={10}
          max={100}
          step={5}
          value={Math.round(value * 100)}
          aria-label={`${def.label} strength`}
          onChange={(e) => setOpacity(planId, def.id, Number(e.target.value) / 100)}
        />
      </label>
      {def.Controls && <def.Controls />}
    </div>
  );
}
