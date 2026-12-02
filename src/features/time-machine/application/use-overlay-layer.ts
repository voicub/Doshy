// Hooks a layer (and the host) use: is my layer on, how strong, how much may it move, and which instant is on screen.
import { useMemo } from 'react';
import { useReducedMotion } from '@/core/hooks/use-reduced-motion';
import { useQuality } from '@/core/lib/quality.store';
import {
  DEFAULT_TIER_MODE,
  useOverlayRegistry,
  type OverlayLayerDef,
  type OverlayMode,
} from './overlay-layer.registry';
import { DEFAULT_OPACITY, usePlanLayers } from './overlay-layers.store';
import { useTimeCursor } from './time-cursor.store';

/** The motion a layer may use on this tier ('off' = hidden on this tier). Reduced motion turns 'full' and 'calm' into 'static'. */
export function useOverlayMode(def: Pick<OverlayLayerDef, 'tiers'>): OverlayMode | 'off' {
  const tier = useQuality((s) => s.tier);
  const reduced = useReducedMotion();
  const mode = def.tiers?.[tier] ?? DEFAULT_TIER_MODE[tier];
  return mode !== 'off' && reduced ? 'static' : mode;
}

export type ActiveOverlay = { def: OverlayLayerDef; opacity: number; mode: OverlayMode };

/** The layers to draw right now, in registry order: on in the panel, not hidden by the tier. (Availability is the host's job: it is a hook per layer.) */
export function useActiveOverlays(): ActiveOverlay[] {
  const layers = useOverlayRegistry((s) => s.layers);
  const { on, opacity } = usePlanLayers();
  const tier = useQuality((s) => s.tier);
  const reduced = useReducedMotion();
  return useMemo(
    () =>
      layers.flatMap((def) => {
        if (!on.includes(def.id)) return [];
        const m = def.tiers?.[tier] ?? DEFAULT_TIER_MODE[tier];
        if (m === 'off') return [];
        const mode: OverlayMode = reduced ? 'static' : m;
        return [{ def, opacity: opacity[def.id] ?? DEFAULT_OPACITY, mode }];
      }),
    [layers, on, opacity, tier, reduced],
  );
}

/**
 * For a layer's own components: `{ active, opacity, mode, at }`. `at` is the instant to draw (null = live); read plan-linked entities from `useStore(s => s.states)`,
 * which the time bar already swaps for the past, and anything else with `useHistorySeries` + `readAt(series, at)`.
 */
export function useOverlayLayer(id: string): {
  active: boolean;
  opacity: number;
  mode: OverlayMode | 'off';
  at: number | null;
} {
  const def = useOverlayRegistry((s) => s.layers.find((l) => l.id === id));
  const { on, opacity } = usePlanLayers();
  const mode = useOverlayMode(def ?? {});
  const at = useTimeCursor((s) => s.at);
  return {
    active: on.includes(id) && mode !== 'off',
    opacity: opacity[id] ?? DEFAULT_OPACITY,
    mode,
    at,
  };
}
