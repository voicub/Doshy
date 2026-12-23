// The walkthrough's lighting rig: what a person standing in the house needs to see on top of the sky's own look (src/features/scene3d/domain/look.utils.ts). The isometric view is
// lit from outside (a sun, a sky dome, a moon) and its rooms are cut open; first person is under a roof, where that light does not reach, so a room at night was a navy box. The
// rig adds, in the one place every light reads (`gradeLook` in src/features/sky/presentation/sky-driver.tsx): a soft interior fill on the hemisphere light (the light every surface has, with no shadow
// to compute), a warm tint on it, a second soft fill from the side (no shadows), and a gentler grade (less contrast, so shadows do not crush to black). No light is added to the scene.
// Everything is a constant below, meant to be tuned here. The rig is only applied while somebody walks (`walkRig.on`).
import { Color } from 'three';
import { clamp, lerp } from '@/core/utils/math-util.utils';
import { roomAtLevel } from '@/features/plans/domain/geometry.utils';
import { isOpenAir } from '@/features/plans/domain/stairs.utils';
import type { Look } from '@/features/scene3d/domain/look.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { roomNameAt } from './walk-map.utils';

/** Natural: the sky's own light with a modest fill, shadows stay honest. Bright: a lit show home. Cozy (the default): warm lamplight feel, soft shadows. */
export type WalkLighting = 'natural' | 'bright' | 'cozy';
export const WALK_LIGHTING_MODES: readonly WalkLighting[] = ['natural', 'bright', 'cozy'];
export const WALK_LIGHTING_DEFAULT: WalkLighting = 'cozy';
export const WALK_LIGHTING_LABEL: Record<WalkLighting, string> = {
  natural: 'Natural',
  bright: 'Bright',
  cozy: 'Cozy',
};
export const asWalkLighting = (v: unknown): WalkLighting =>
  WALK_LIGHTING_MODES.find((m) => m === v) ?? WALK_LIGHTING_DEFAULT;

/** What one mode adds at day and at night, inside a room (`room` = 1). Hemisphere and side fill are light intensities, `warm` is how far the colours move toward the interior tints (0..1). */
type Profile = {
  hemiDay: number;
  hemiNight: number;
  fillDay: number;
  fillNight: number;
  warm: number;
  /** Teal added to the darkest tones by the grade, at night (display-referred 0..1): lifts the blacks a little. */
  lift: number;
  /** Multiplier of the grade's S-curve: 1 keeps the isometric contrast, less keeps shadows from crushing. */
  contrast: number;
  saturation: number;
};

export const PROFILES: Record<WalkLighting, Profile> = {
  natural: {
    hemiDay: 0.2,
    hemiNight: 0.85,
    fillDay: 0.1,
    fillNight: 0.3,
    warm: 0.15,
    lift: 0.02,
    contrast: 0.6,
    saturation: 1,
  },
  bright: {
    hemiDay: 0.5,
    hemiNight: 1.35,
    fillDay: 0.3,
    fillNight: 0.6,
    warm: 0.35,
    lift: 0.035,
    contrast: 0.4,
    saturation: 1.05,
  },
  cozy: {
    hemiDay: 0.35,
    hemiNight: 1.2,
    fillDay: 0.2,
    fillNight: 0.5,
    warm: 0.6,
    lift: 0.028,
    contrast: 0.5,
    saturation: 1.02,
  },
};

/** Outdoors (a balcony, the garden) the rig keeps this share of what it adds inside: the sky is already the light there. */
export const OUTDOOR_SHARE = 0.4;
/** The eye settling between a bright and a dark place: damp rate (1/s), about 1.2 s to be at home. Off on Eco and Light (and under reduced motion): the rig is on the day it is in. */
export const ADAPT_RATE = 2.2;

/**
 * The finishing passes while somebody walks (src/features/scene3d/presentation/post-fx.tsx): no film grain or lens fringing (they read as a camera, and as noise up close), a soft
 * vignette, and ambient occlusion with a shorter reach and half the strength so corners and the feet of furniture are shaded, not blackened.
 */
export const WALK_FX = {
  vignette: 0.18,
  grain: 0,
  ao: { aoRadius: 0.7, distanceFalloff: 1.4, intensity: 1.3 },
} as const;

const WARM_SKY = new Color('#ffe7c8'); // lamplit ceiling and walls
const WARM_GROUND = new Color('#c9a77f'); // light bounced off a wood floor
const NIGHT_GROUND = new Color('#43485e'); // the floor and furniture's own bounce at night: a dusk blue, not black
const WARM_FILL = new Color('#ffd9aa');

/** The rig's state: written by the walker (the frame loop), read by the sky driver. Plain, never React state. `amount` is how much of the rig is in force (0 .. 1): it grows over the flight in and fades over the flight out. */
export type WalkRig = { on: boolean; mode: WalkLighting; room: number; amount: number };

/**
 * Adds the rig to a sky look in place. `daylight` is 0 at night .. 1 at day (`live.daylight`); `rig.room` is 1 in a room under a roof and eases to 0 out of doors.
 * The hemisphere is both the interior fill and, through its ground colour, what lights ceilings and the undersides of things.
 */
export function applyWalkLook(L: Look, rig: WalkRig, daylight: number): void {
  const a = clamp(rig.amount, 0, 1);
  if (!rig.on || a === 0) return;
  const p = PROFILES[rig.mode];
  const night = 1 - clamp(daylight, 0, 1);
  const inside = clamp(rig.room, 0, 1);
  const share = lerp(OUTDOOR_SHARE, 1, inside) * a;
  const warm = p.warm * inside * a;
  L.hemiI += lerp(p.hemiDay, p.hemiNight, night) * share;
  L.hemiSky.lerp(WARM_SKY, warm * (0.5 + 0.5 * night));
  L.hemiGround.lerp(NIGHT_GROUND, night * share * 0.85).lerp(WARM_GROUND, warm * 0.6);
  L.fillI += lerp(p.fillDay, p.fillNight, night) * share;
  L.fillC.lerp(WARM_FILL, warm);
  L.contrast *= lerp(1, p.contrast, a);
  L.shadowLift[1] += p.lift * night * 0.8 * a;
  L.shadowLift[2] += p.lift * night * a;
  L.saturation += Math.max(0, p.saturation - L.saturation) * a;
}

/** Is a walker here under a roof? A room that is not a terrace, lawn or balcony, or the building's own corridor. Outside any room (the garden) is not. */
export function indoorAt(plan: Plan, levelId: string, x: number, y: number): boolean {
  const room = roomAtLevel(plan, levelId, x, y);
  return room ? !isOpenAir(room) : roomNameAt(plan, levelId, x, y) === 'Building hallway';
}

/** One frame of the eye settling toward the room it is in: `room` moves toward 1 (inside) or 0 (outside). `snap` takes it at once. Returns the new value. */
export function adaptRoom(room: number, inside: boolean, dt: number, snap: boolean): number {
  const target = inside ? 1 : 0;
  if (snap) return target;
  const next = lerp(room, target, 1 - Math.exp(-ADAPT_RATE * Math.max(0, dt)));
  return Math.abs(next - target) < 0.004 ? target : next;
}

/** What the walker tells the rig each frame. */
export type WalkRigStep = {
  mode: WalkLighting;
  amount: number;
  inside: boolean;
  dt: number;
  snap: boolean;
};

/** One frame of the rig: takes the mode and amount, settles `room` toward where the walker is. Returns true while another frame is needed (still settling, or a change not yet drawn). */
export function stepRig(rig: WalkRig, s: WalkRigStep): boolean {
  const unseen = rig.mode !== s.mode || !rig.on;
  rig.on = true;
  rig.mode = s.mode;
  rig.amount = s.amount;
  rig.room = adaptRoom(rig.room, s.inside, s.dt, s.snap);
  return unseen || rig.room !== (s.inside ? 1 : 0);
}
