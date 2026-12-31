// The exploded view's geometry and timing: how far each storey and layer of the house lifts for an amount from 0 to 1, how the amount eases, and what the camera must frame.
// Pure: the store is src/core/lib/exploded.store.ts, the live eased value src/features/scene3d/domain/exploded.runtime.ts, the groups that apply it src/features/scene3d/presentation/exploded-layer.tsx.
import { effectiveMode, type ExplodedMode } from '@/core/lib/exploded.utils';

/** What a storey is made of, bottom to top. The floor (slab, room floors) never lifts inside its storey. */
export type Layer = 'floor' | 'furniture' | 'walls' | 'roof';
export const LAYERS: readonly Layer[] = ['floor', 'furniture', 'walls', 'roof'];

/** What a layer is called: the top one is the roof, or the ceiling slab of a house without one (an apartment, a flat top). */
export const layerLabel = (layer: Layer, hasRoof: boolean): string =>
  layer === 'roof'
    ? hasRoof
      ? 'Roof'
      : 'Ceiling'
    : layer === 'walls'
      ? 'Walls'
      : layer === 'floor'
        ? 'Floor'
        : 'Furniture';

/** Levels: air (m) added between two storeys at amount 1, and between the top storey and the roof. */
export const LEVEL_GAP = 2.4;
export const ROOF_GAP = 1.6;
/** Layers: how far (m) each layer rises above its floor at amount 1. Furniture clears the slab, the walls clear the tallest furniture, the roof (or the ceiling slab) clears the wall tops. */
export const LAYER_LIFT: Record<Layer, number> = { floor: 0, furniture: 1.5, walls: 4, roof: 5.2 };

/** Lift (m, at amount 1) of storey `index` (0 = lowest) in the mode. In Layers the next storey starts above the roof layer of the one below. */
export const levelLift = (mode: ExplodedMode, index: number): number =>
  index * (mode === 'layers' ? LAYER_LIFT.roof : LEVEL_GAP);

/** Lift (m, at amount 1) of a layer above its own storey. In Levels only the roof leaves the top storey. */
export const layerLift = (mode: ExplodedMode, layer: Layer): number =>
  mode === 'layers' ? LAYER_LIFT[layer] : layer === 'roof' ? ROOF_GAP : 0;

/** The mode that applies to a plan with this many storeys (Levels needs two). */
export const modeFor = (mode: ExplodedMode, levelCount: number): ExplodedMode =>
  effectiveMode(mode, levelCount);

/** How high (m) the roof layer of the top storey ends up above where it stands assembled, at `amount`: the camera frames this much more height. */
export function totalLift(mode: ExplodedMode, levelCount: number, amount: number): number {
  const m = modeFor(mode, levelCount);
  return amount * (levelLift(m, Math.max(0, levelCount - 1)) + layerLift(m, 'roof'));
}

/**
 * The height range (m above the ground) the camera frames when one part has the focus: the focused storey (Levels) or the focused layer of every storey (Layers), `height` tall above where
 * it floats at `amount`. Null without a focus (or one that names nothing): the whole stack is framed.
 */
export function focusRange(
  mode: ExplodedMode,
  levels: readonly { id: string; elevation: number }[],
  focus: string | null,
  amount: number,
  height: number,
): { low: number; high: number } | null {
  if (focus === null) return null;
  const m = modeFor(mode, levels.length);
  const lows = levels.flatMap((l, i) => {
    const base = l.elevation + amount * levelLift(m, i);
    if (m === 'levels') return l.id === focus ? [base] : [];
    return LAYERS.includes(focus as Layer) ? [base + amount * layerLift(m, focus as Layer)] : [];
  });
  return lows.length ? { low: Math.min(...lows), high: Math.max(...lows) + height } : null;
}

/** Rate (1/s) of the easing: about 0.9 s to settle. */
export const EXPLODE_RATE = 5;
/** Below this distance to the target the value lands on it (no endless tail: the picture can go idle). */
const SNAP = 0.002;

/** One frame of the animation: eases `current` toward `target` (a jump when motion is reduced, or when `dt` is not a number). Same result whatever the frame rate. */
export function stepToward(current: number, target: number, dt: number, reduced: boolean): number {
  if (reduced || !Number.isFinite(dt)) return target;
  if (Math.abs(target - current) < SNAP) return target;
  const a = 1 - Math.exp(-EXPLODE_RATE * Math.min(Math.max(dt, 0), 0.1)); // a frame that came late must not eat the move
  return current + (target - current) * a;
}

export type LayerTag = { key: string; level: string; layer: Layer | null; label: string };

/**
 * The floating labels: one per storey in Levels (its name), one per layer in Layers (the storey's name in front when there are several storeys; the roof layer only
 * on the top one). `key` is what a tap focuses: the level id in Levels, the layer id in Layers.
 */
export function explodedTags(
  mode: ExplodedMode,
  levels: readonly { id: string; name: string }[],
  hasRoof = true,
): LayerTag[] {
  const m = modeFor(mode, levels.length);
  if (m === 'levels')
    return levels.map((l) => ({ key: l.id, level: l.id, layer: null, label: l.name }));
  const many = levels.length > 1;
  return levels.flatMap((l, i) =>
    LAYERS.filter((layer) => layer !== 'roof' || i === levels.length - 1).map((layer) => ({
      key: layer,
      level: l.id,
      layer,
      label: many
        ? `${l.name} ${layerLabel(layer, hasRoof).toLowerCase()}`
        : layerLabel(layer, hasRoof),
    })),
  );
}

/** Is this piece shown given the focus? Everything with no focus; with one only the focused level (Levels) or layer (Layers). */
export function focusShows(
  mode: ExplodedMode,
  focus: string | null,
  levelId: string,
  layer: Layer | null,
): boolean {
  if (focus === null) return true;
  return mode === 'levels' ? focus === levelId : layer === null || focus === layer;
}
