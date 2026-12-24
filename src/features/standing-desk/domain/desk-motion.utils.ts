// How a desk travels between two heights, and which height it is heading for. Pure and fixed step, so the 3D view and the tests see the same motion.
import type { DeskRange } from './desk-height.utils';

/**
 * Calibration knob: top speed (m/s) of a desk the owner moves. A real motorised desk does about 0.03 to 0.04 m/s, which is too slow to watch (a full
 * stroke would take 20 seconds), so the picture runs about five times faster: a full stroke takes about 3.5 seconds.
 */
export const DESK_SPEED = 0.2;
/** Top speed (m/s) while following a real desk through its Home Assistant entity: the real speed, so the picture does not run ahead of the desk. */
export const REAL_DESK_SPEED = 0.04;
/** Acceleration and braking (m/s^2): the ease in and ease out. */
export const DESK_ACCEL = 0.5;
/** A command to a real desk is believed for this long (s) before the entity is trusted again, or until the entity reaches it. */
export const COMMAND_HOLD_S = 20;
/** The entity reached the commanded height when it is this close (m). */
export const REACHED = 0.015;

const STEP = 1 / 120; // fixed sub step (s)
const ARRIVED = 0.0005; // close and slow enough to stop (m, m/s)

export type DeskMotion = { h: number; v: number };

/** Advances one desk `dt` seconds toward `target`: accelerates (`accel`, m/s^2) up to `speed`, brakes so it stops on the target without overshoot. */
export function stepDesk(
  m: DeskMotion,
  target: number,
  dt: number,
  speed: number,
  accel = DESK_ACCEL,
): DeskMotion {
  let { h, v } = m;
  let left = Math.min(Math.max(dt, 0), 0.25);
  while (left > 0) {
    const s = Math.min(STEP, left);
    left -= s;
    const dist = target - h;
    if (Math.abs(dist) < ARRIVED && Math.abs(v) < accel * STEP * 2) {
      return { h: target, v: 0 };
    }
    // the speed that still lets it brake in time, toward the target
    const want = Math.sign(dist) * Math.min(speed, Math.sqrt(2 * accel * Math.abs(dist)));
    const dv = accel * s;
    v = v < want ? Math.min(want, v + dv) : Math.max(want, v - dv);
    h += v * s;
    if ((target - h) * dist <= 0) return { h: target, v: 0 }; // reached or crossed the target: stop on it, never overshoot
  }
  return { h, v };
}

/** A command sent to a real desk: the height asked for and when (clock seconds) it stops being believed. */
export type DeskCommand = { h: number; until: number };

/**
 * The height a desk heads for. Its own stored height, unless a real desk is linked and reports one; right after a command to the real desk the commanded height
 * wins until the entity gets there or `COMMAND_HOLD_S` passes, so the picture does not swing back to the old reading while the real desk starts up.
 */
export function deskTarget(a: {
  stored: number;
  entity: number | null;
  command?: DeskCommand;
  now: number;
  range: DeskRange;
}): { h: number; real: boolean } {
  const { stored, entity, command, now } = a;
  if (command && now < command.until && (entity === null || Math.abs(entity - command.h) > REACHED))
    return { h: command.h, real: entity !== null };
  return entity !== null ? { h: entity, real: true } : { h: stored, real: false };
}
