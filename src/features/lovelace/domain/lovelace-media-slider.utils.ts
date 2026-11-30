import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// The maths of a draggable slider (the seek bar, the volume, a blind position, a tilt): pointer to fraction, keyboard steps, a throttle that decides when a service call may go,
// and the optimistic value a slider keeps until Home Assistant reports the new one. Pure.

/** 0..1 for a pointer at `pointer` on a track that starts at `start` and is `length` long (px, one axis); `invert` flips it (a vertical slider is full at the top). */
export function sliderFraction(
  pointer: number,
  start: number,
  length: number,
  invert = false,
): number {
  if (!Number.isFinite(pointer) || !Number.isFinite(start) || !(length > 0)) return 0;
  const f = clamp((pointer - start) / length, 0, 1);
  return invert ? 1 - f : f;
}

/** A fraction snapped to a step of the value range (`step` 1 of 0..100 = whole percent). A step of 0 or less leaves it as is. */
export function snapFraction(fraction: number, range: number, step: number): number {
  const f = clamp(fraction, 0, 1);
  if (!(step > 0) || !(range > 0)) return f;
  return clamp((Math.round((f * range) / step) * step) / range, 0, 1);
}

/** The fraction after an arrow key: `dir` is +1 or -1, `step` the fraction one press moves. */
export const keyedFraction = (fraction: number, dir: 1 | -1, step: number): number =>
  clamp(Math.round((fraction + dir * step) * 10000) / 10000, 0, 1);

/** May a call go now? `lastAt` is when the previous one went (null: never). When not, `waitMs` says how long until it may (send the latest value then). */
export function throttleDecision(
  lastAt: number | null,
  now: number,
  intervalMs: number,
): { sendNow: boolean; waitMs: number } {
  if (lastAt === null || now - lastAt >= intervalMs || now < lastAt)
    return { sendNow: true, waitMs: 0 };
  return { sendNow: false, waitMs: intervalMs - (now - lastAt) };
}

export type Pending = { value: number; at: number };
export const PENDING_HOLD_MS = 2000;

/**
 * What a slider shows: the value it just sent while Home Assistant has not caught up (so the handle does not jump back for a moment), else what Home Assistant reports.
 * Once the report matches (within `epsilon`) or `holdMs` is over, the report wins.
 */
export function shownValue(
  reported: number | null,
  pending: Pending | undefined,
  now: number,
  epsilon = 0.01,
  holdMs = PENDING_HOLD_MS,
): number | null {
  if (!pending || now - pending.at >= holdMs || now < pending.at) return reported;
  if (reported !== null && Math.abs(reported - pending.value) <= epsilon) return reported;
  return pending.value;
}
