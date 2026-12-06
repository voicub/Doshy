// Switching the layers of the Live view as one: the heat maps, the live layers and the registered overlay layers are three stores, the Layers sheet shows one list.
// `chooseLayer` turns exactly one on (or none) in all three; `useActiveLayerKeys` says what is on; `cycleLayer` is the L hotkey.
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useOverlayRegistry } from '@/features/time-machine/application/overlay-layer.registry';
import { useOverlayLayers } from '@/features/time-machine/application/overlay-layers.store';
import { useHeatMap, useShownHeat } from './heatmap.store';
import { useLiveLayer } from './live-layer.store';
import { overlayKey, parseLayerKey, type LayerKey, type LiveLayerId } from './layer-choice.utils';
import type { HeatMetric } from '@/features/live/domain/heatmap.utils';

const NO_IDS: string[] = [];

/** Exactly this layer on and every other off, in all three stores (a store that already has the right value is not written). `null`: nothing on. A layer's strength settings are kept. */
export function chooseLayer(key: LayerKey | null): void {
  const want = key ? parseLayerKey(key) : null;
  const live = useLiveLayer.getState();
  const liveWant: LiveLayerId | 'off' = want?.kind === 'live' ? (want.id as LiveLayerId) : 'off';
  if (live.layer !== liveWant) live.setLayer(liveWant);
  const heat = useHeatMap.getState();
  const heatWant: HeatMetric | 'off' = want?.kind === 'heat' ? (want.id as HeatMetric) : 'off';
  if (heat.metric !== heatWant) heat.setMetric(heatWant);
  const planId = useActivePlan.getState().id;
  if (!planId) return;
  const store = useOverlayLayers.getState();
  const on = store.byPlan[planId]?.on ?? NO_IDS;
  const overlayWant = want?.kind === 'overlay' ? want.id : null;
  const same = overlayWant ? on.length === 1 && on[0] === overlayWant : on.length === 0;
  if (!same) store.select(planId, overlayWant);
}

/** The keys of every layer that is on now, in list order: the heat map that is really drawn, the live layer, the registered layers that exist. Usually one; several only after an older choice or a hotkey. */
export function useActiveLayerKeys(): LayerKey[] {
  const heat = useShownHeat();
  const live = useLiveLayer((s) => s.layer);
  const planId = useActivePlan((s) => s.id);
  const on = useOverlayLayers(
    useShallow((s) => (planId ? s.byPlan[planId]?.on : undefined) ?? NO_IDS),
  );
  const registered = useOverlayRegistry((s) => s.layers);
  return useMemo(() => {
    const out: LayerKey[] = [];
    if (heat !== 'off') out.push(`heat:${heat}`);
    if (live !== 'off') out.push(`live:${live}`);
    for (const def of registered) if (on.includes(def.id)) out.push(overlayKey(def.id));
    return out;
  }, [heat, live, on, registered]);
}

/** The L key: the next live layer (off, heat, humidity, presence, power, pipes, off), replacing whatever else is on. */
export function cycleLayer(): void {
  useLiveLayer.getState().cycleLayer();
  const next = useLiveLayer.getState().layer;
  chooseLayer(next === 'off' ? null : `live:${next}`);
}
