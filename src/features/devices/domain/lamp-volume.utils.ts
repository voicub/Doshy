// The light a lit lamp puts in the air: a soft cone under a ceiling fixture and a halo around every lamp. Pure; the 3D side is presentation/lamp-volume.tsx. The colour and level
// come from the lamp's own frame (src/features/devices/application/use-item-frame.ts: Home Assistant's brightness and colour, eased), so a lamp that is off draws nothing.
import { lampGain, viewFade } from '@/core/lib/volumetric.utils';

/** Fixtures above this height (m) hang from the ceiling and get a cone (the same line the floor pool uses). */
export const CEILING_Y = 1.8;
/** Emitters below this height (m) are strips and floor glows: they have a pool, not a halo. */
const MIN_Y = 0.25;
/** Cone and halo brightness at full level, before the day and the air. */
const CONE_OPACITY = 0.3;
const HALO_OPACITY = 0.34;
/** The cone reaches the floor; its radius there is this share of its height, within these limits (m). */
const CONE_SPREAD = 0.42;
const CONE_R_MIN = 0.5;
const CONE_R_MAX = 1.5;
const HALO_MIN = 0.7;
const HALO_MAX = 1.7;
/** The cone ends this far above the floor, under the pool's own plane. */
const FLOOR_GAP = 0.04;

export type LampVolumeShape = {
  /** The cone: its apex at the emitter, its base at the floor. Absent on a lamp below the ceiling. */
  cone?: { height: number; radius: number };
  /** Side of the halo sprite (m). */
  halo: number;
};

/**
 * What a lamp draws: `lightY` is the emitter's height above the item's floor, `drop` how far under it the bulb sits, `span` the item's larger footprint side. Null for a floor
 * level glow (LED strip), which has no halo.
 */
export function lampVolumeShape(p: {
  lightY: number;
  drop: number;
  span: number;
}): LampVolumeShape | null {
  if (p.lightY < MIN_Y) return null;
  const halo = Math.min(HALO_MAX, Math.max(HALO_MIN, p.span * 1.6));
  if (p.lightY <= CEILING_Y) return { halo };
  const height = Math.max(0.3, p.lightY - p.drop - FLOOR_GAP);
  return {
    cone: { height, radius: Math.min(CONE_R_MAX, Math.max(CONE_R_MIN, height * CONE_SPREAD)) },
    halo: Math.min(HALO_MAX, halo),
  };
}

/**
 * Opacity of a lamp's cone and halo. `level` is the lamp's eased glow 0..1 (0 when off), `k` its intensity share (`light.k`), `daylight` and `air` the sky (`lampGain`), `distance`
 * the walker's distance to the lamp (m; omit for the isometric camera, which has no view limit).
 */
export function lampVolumeOpacity(p: {
  level: number;
  k: number;
  daylight: number;
  air: number;
  distance?: number;
}): { cone: number; halo: number } {
  const on =
    p.level *
    p.k *
    lampGain(p.daylight, p.air) *
    (p.distance === undefined ? 1 : viewFade(p.distance));
  return { cone: on * CONE_OPACITY, halo: on * HALO_OPACITY };
}
