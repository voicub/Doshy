// The lift ride as a timeline. Pure: src/features/walkthrough/presentation/walk-hall-ride.tsx steps a clock through it and does what each stage says.
//
// dim    the walker steps into the open doors and the picture darkens
// cabin  inside the car: the doors have closed behind, the car rides, then its far doors open
// dark   the picture darkens again, the walker is set down at the other end at the end of it
// arrive the picture clears: the walker stands in front of open doors, facing out
import { SPEED_FACTOR, type LiftSpeed } from '@/features/plans/domain/hallway-look.utils';

export type RideStage = 'dim' | 'cabin' | 'dark' | 'arrive' | 'done';
export type RideKind = 'full' | 'short' | 'none';

/** Seconds of each stage at normal speed. Eco and Light take the short ride (no long fades); reduced motion takes none (the walker is simply there). */
const FULL = { dim: 0.3, cabin: 2.1, dark: 0.35, arrive: 0.35 };
const SHORT = { dim: 0.12, cabin: 0.7, dark: 0.15, arrive: 0.15 };
/** The car's doors open in the last part of the cabin stage. */
const OPENING = 0.6;

export type RideTimes = {
  dim: number;
  cabin: number;
  dark: number;
  arrive: number;
  opening: number;
};

/** The stage lengths for a kind of ride and the lift's speed: a slower lift rides longer, the fades stay as they are. */
export function rideTimes(kind: RideKind, speed: LiftSpeed): RideTimes {
  if (kind === 'none') return { dim: 0, cabin: 0, dark: 0, arrive: 0, opening: 0 };
  const base = kind === 'full' ? FULL : SHORT;
  const f = SPEED_FACTOR[speed];
  return {
    dim: base.dim,
    cabin: base.cabin / f,
    dark: base.dark,
    arrive: base.arrive,
    opening: Math.min(OPENING, base.cabin / f / 2),
  };
}

export type RideFrame = {
  stage: RideStage;
  /** seconds into the stage */
  at: number;
  /** how far the car's far doors stand open, 0 to 1 */
  doors: number;
  /** how long the stage lasts (s) */
  length: number;
};

/** Where a ride `t` seconds in is. `done` once every stage is over. */
export function rideFrame(t: number, times: RideTimes): RideFrame {
  const stages = [
    ['dim', times.dim],
    ['cabin', times.cabin],
    ['dark', times.dark],
    ['arrive', times.arrive],
  ] as const;
  let start = 0;
  for (const [stage, length] of stages) {
    if (t < start + length) {
      const at = t - start;
      const doors =
        stage === 'cabin'
          ? Math.max(0, Math.min(1, (at - (length - times.opening)) / (times.opening || 1)))
          : stage === 'dark' || stage === 'arrive'
            ? 1
            : 0;
      return { stage, at, doors, length };
    }
    start += length;
  }
  return { stage: 'done', at: 0, doors: 1, length: 0 };
}

/** The veil's darkness (0 to 1) a stage is heading for. */
export const veilOf = (stage: RideStage): number => (stage === 'dim' || stage === 'dark' ? 1 : 0);
