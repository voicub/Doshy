import type { Knobs } from '@/core/lib/quality.store';
import type { ClothRole } from './cloth.model';
import type { ClothSide } from './cloth-pose.utils';
import type { ClothConfig } from './cloth-sim.utils';

/** How far from the view (metres) a model curtain may be and still be simulated, and how tall it must look on screen (pixels) to be worth it. */
export const VIEW_REACH = 12;
export const MIN_SCREEN_PX = 80;

/** Whether a curtain is worth simulating this frame: on screen, close enough, big enough on screen. */
export function worthSimulating(v: { onScreen: boolean; dist: number; px: number }): boolean {
  return v.onScreen && v.dist <= VIEW_REACH && v.px >= MIN_SCREEN_PX;
}

/**
 * Which curtains are simulated now: of those that want to be (`wants`, with their distance from the view), the nearest `max`; equal distances keep id order, so the choice is the
 * same every frame and two curtains never take turns.
 */
export function chooseAwake(
  wants: readonly { id: string; dist: number }[],
  max: number,
): Set<string> {
  const sorted = [...wants].sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : 1));
  return new Set(sorted.slice(0, Math.max(0, max)).map((w) => w.id));
}

/** How much the air moves a cloth: a net flies, a heavy blackout cloth hardly lifts. */
export const lightnessOf = (role: ClothRole): number =>
  role === 'sheer' ? 1 : role === 'plain' ? 0.7 : 0.4;

/** A number from an id, stable across reloads, so every curtain gusts out of step with its neighbours. */
export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 6283) / 1000;
}

/** The solver's settings for one curtain: the tier's grid and steps, the piece's size (m), where the rod is (`hang`, metres above the base; undefined = the top), the role and the id. */
export function clothConfig(
  k: Knobs['cloth'],
  piece: { w: number; h: number; d: number; elev: number },
  o: { side: ClothSide; hang: number | undefined; role: ClothRole; id: string },
): ClothConfig {
  return {
    nx: k.nx,
    ny: k.ny,
    w: piece.w,
    h: piece.h,
    elev: piece.elev,
    wallZ: -piece.d / 2,
    side: o.side,
    hangY: Math.min(piece.h, Math.max(0, o.hang ?? piece.h)),
    hz: k.hz,
    substeps: k.substeps,
    iterations: k.iterations,
    lightness: lightnessOf(o.role),
    seed: seedOf(o.id),
  };
}
