import type { Color, Group, MeshBasicMaterial, MeshStandardMaterial, PointLight } from 'three';
import type { CurtainLayer, Drape } from '@/features/appliances/domain/curtain.utils';

export type SpinFx = {
  kind: 'spin';
  axis: 'x' | 'y' | 'z';
  rad: number;
  swing?: number;
  pivot?: number;
};
export type SwayFx = {
  kind: 'sway';
  phase: number;
  still?: true;
  drape?: Drape;
  layer?: CurtainLayer;
};
/** A part of a height adjustable desk that follows the desktop up by `k` times the extra height (Part.rise); `y0` is its drawn height. */
export type RiseFx = { kind: 'rise'; k: number; y0: number };
export type Fx = SpinFx | SwayFx | RiseFx | undefined;

/** How an item's parts move: the per-part effects, and for a curtain the openness each layer is heading for and the card its tap opens. */
export type ItemMotion = {
  fx: Fx[];
  /** The openness each curtain layer settles at; undefined = no reading, so that layer keeps the look it was modelled with. */
  goals: Record<CurtainLayer, number | undefined>;
  /** A cover is behind either layer: the tap opens the curtain card instead of toggling one entity. */
  curtainCard: boolean;
  openCurtain: (x: number, y: number) => void;
  /** A window beside this curtain is open: it stirs. */
  nearOpen: boolean;
  /** Each moving part's own openness, damped toward its layer's goal. */
  drapeO: { current: Record<number, number> };
};

/** Everything that changes every frame, kept off React state: refs the render hands to the scene graph, plus the damped values. */
export type ItemFrame = {
  /** The glow level now (read by a car's lamps). */
  level: { current: number };
  /** Eased 0..1 heat of a radiator (read by its halo). */
  heat: { current: number };
  /** The materials the lamp's colour and level are written into: a catalog piece's glow parts (by part index) or a model light's glowing materials. */
  glowMats: { current: (Pick<MeshStandardMaterial, 'emissive' | 'emissiveIntensity'> | null)[] };
  poolMats: { current: (MeshBasicMaterial | null)[] };
  partRefs: { current: (Group | null)[] };
  lightRef: { current: PointLight | null };
  body: { current: Group | null };
  target: number;
  color: Color;
  work: Color;
  shadowTick: number;
  angles: number[];
  spinK: number;
  swayK: number;
  /** Height adjustable desks: how far the desktop is above the pose the parts are drawn in (m), written by useDeskDrive. */
  lift: { current: number };
};
