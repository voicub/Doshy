// The overlay layer registry: the one place a 3D overlay of the Live view (a heat wash, the circuit map, the Wi-Fi coverage, the people) registers itself.
// The Layers panel lists what is registered, the layer host draws the active ones inside every level. A feature registers in a `<name>-layer.tsx` file of its own (a component file: kebab-case, no dotted role)
// and the shell imports that file once (src/app/_shell/overlay-layers.registry.ts); see docs/time-machine.md.
import type { ComponentType } from 'react';
import { create } from 'zustand';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Tier } from '@/core/lib/quality.store';

/**
 * analysis: paints the floors with one colour story (temperature, comfort, Wi-Fi, solar gain...): only ONE analysis layer is active at a time, the next one replaces it.
 * infrastructure: the hidden physical layers (circuits, pipes, cables): any number can stack.
 * people: markers of who is where: any number can stack.
 */
export type OverlayGroup = 'analysis' | 'infrastructure' | 'people';
export const OVERLAY_GROUPS: readonly OverlayGroup[] = ['analysis', 'infrastructure', 'people'];
export const GROUP_LABEL: Record<OverlayGroup, string> = {
  analysis: 'Analysis (one at a time)',
  infrastructure: 'Hidden layers',
  people: 'People',
};

/**
 * How much a layer moves, resolved from the graphics tier and the reduced motion setting (`useOverlayMode`):
 * full: animation allowed (Detailed, Ultra); calm: slow or rare changes only (Balanced); static: one still picture, redrawn only when the data or the cursor changes (Eco, Light, reduced motion).
 */
export type OverlayMode = 'full' | 'calm' | 'static';
export const DEFAULT_TIER_MODE: Record<Tier, OverlayMode | 'off'> = {
  eco: 'static',
  low: 'static',
  medium: 'calm',
  high: 'full',
  ultra: 'full',
};

/** What the legend shows under the Layers button while the layer is on. */
export type OverlayLegend = {
  title: string;
  unit?: string;
  /** A colour ramp, low to high (CSS colours). */
  ramp?: { value: number; color: string; label?: string }[];
  /** Or a list of swatches. */
  items?: { label: string; color: string }[];
  /** One plain sentence: what the colours mean or what is estimated. */
  note?: string;
};

export type OverlaySceneProps = {
  /** The level this copy draws (the host mounts the scene once per level, inside the level's group, so y = 0 is that floor). */
  levelId: string;
  /** 0..1 from the panel's slider; multiply your material opacity by it. */
  opacity: number;
  mode: OverlayMode;
};

export type OverlayLayerDef = {
  /** kebab-case, never renamed once shipped (it is saved in the owner's choices). */
  id: string;
  label: string;
  /** One short sentence for the panel row. */
  hint?: string;
  icon: ComponentType<{ size?: number }>;
  group: OverlayGroup;
  /** Overrides of `DEFAULT_TIER_MODE`; 'off' hides the layer on that tier (the panel says so). */
  tiers?: Partial<Record<Tier, OverlayMode | 'off'>>;
  /** The 3D drawing, a react-three-fiber component. Mounted once per level while the layer is on. Never calls `getInjection` while rendering. */
  Scene: ComponentType<OverlaySceneProps>;
  /** A hook returning the legend, or null when there is nothing to explain. Called by the legend strip while the layer is on. */
  useLegend?: () => OverlayLegend | null;
  /** Controls shown in the Layers panel under the row while the layer is on (a metric picker, a comfort band, a day slider...). */
  Controls?: ComponentType;
  /** A hook: is the layer useful for this plan (a circuit layer with no fuse box is not)? false hides it. */
  useAvailable?: () => boolean;
  /** Entities the time bar should also follow while it replays (it adds them to the plan's own linked entities, at most 120 in all). */
  replayEntities?: (plan: Plan, states: Record<string, HAState>) => string[];
};

type Registry = { layers: OverlayLayerDef[]; register: (def: OverlayLayerDef) => void };

/** Registered layers, by group then label. Registering the same id again replaces it (hot reload). */
export const useOverlayRegistry = create<Registry>()((set) => ({
  layers: [],
  register: (def) =>
    set((s) => ({
      layers: [...s.layers.filter((l) => l.id !== def.id), def].sort(
        (a, b) =>
          OVERLAY_GROUPS.indexOf(a.group) - OVERLAY_GROUPS.indexOf(b.group) ||
          a.label.localeCompare(b.label),
      ),
    })),
}));

/** Call at module scope in the layer's own file. */
export const registerOverlayLayer = (def: OverlayLayerDef): void =>
  useOverlayRegistry.getState().register(def);

/** Every registered layer's extra replay entities for this plan (deduplicated, in registry order). */
export function overlayReplayEntities(plan: Plan, states: Record<string, HAState>): string[] {
  const out = new Set<string>();
  for (const l of useOverlayRegistry.getState().layers)
    for (const id of l.replayEntities?.(plan, states) ?? []) out.add(id);
  return [...out];
}
