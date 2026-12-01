// First-person body physics: walking on the floor and jumping. Pure and deterministic (no clock, no browser): the rig (src/features/walkthrough/presentation/walk-rig.tsx) calls
// `stepFrame` once per frame and it advances the body in fixed ticks, so the same input gives the same arc at any frame rate. What a move may do on the floor (walls, furniture,
// steps, stairs) is src/features/walkthrough/domain/walk-collide.utils.ts; this file adds the third axis.
//
// Rules a jump follows (nothing here is a new "stand on furniture" rule):
//  * Walls, furniture footprints and floor holes stop a jumper exactly as they stop a walker, at any height: a jump never crosses a wall, a window or the building shell, and
//    a sofa, bed or counter is not landed on (furniture is not a floor in the walkthrough). Mats and rugs are floor, so a jump over one lands on the floor as before.
//  * Landing places are the floors the walker already knows: the ground, a raised floor no higher than the jump reaches, steps and stairs (their ramps), another storey's floor.
//  * The ceiling is the storey's wall height (`ceilingOf`): the head stops the rise and the jumper falls back. Hanging lamps are not modelled.
import { approach, wishVelocity, type Intent, type Vec } from './walk-move.utils';
import { ceilingOf, stepWalker, type WalkWorld, type Walker } from './walk-collide.utils';

/** Gravity (m/s2). */
export const GRAVITY = 9.81;
/**
 * How high a standing jump lifts the feet (m): THE calibration knob for the jump. About what a relaxed hop reaches; the launch speed follows from it. Raise it for a floatier home,
 * lower it for a stricter one; the arcs, the ceiling bump and the reach of raised floors all follow.
 */
export const JUMP_PEAK = 0.5;
export const JUMP_SPEED = Math.sqrt(2 * GRAVITY * JUMP_PEAK);
/** A fall never gets faster than this (m/s). */
export const MAX_FALL = 12;
/** A jump may still start this long (s) after the feet leave the floor without a jump (a fall off an edge): the "coyote time" that forgives a late press. */
export const COYOTE_S = 0.1;
/** A press this long (s) before landing still jumps on touching down. */
export const BUFFER_S = 0.12;
/** In the air the feet do not grip: velocity follows the wish this much as firmly as on the floor. */
export const AIR_CONTROL = 0.3;
/** The physics clock (s): the frame's time is spent in ticks of this length, so the result does not depend on the frame rate. */
export const TICK = 1 / 240;
/** The finished floor lies this far above its level's origin (RoomFloor); the eye is measured from there. */
export const FLOOR_T = 0.06;
/** The head's top is this far above the eye (m): the room the head needs under a ceiling. */
export const HEAD_CLEAR = 0.12;
/** A jump that would have less room than this to rise (m) is not taken: a ceiling right on the head. */
const MIN_RISE = 0.03;
/** Landing dip: the eye sinks this much per m/s of landing speed, never more than the maximum (m). The rig eases it away; it is off under reduced motion. */
export const DIP_PER_SPEED = 0.012;
export const DIP_MAX = 0.05;

/** The walker plus what a jump needs. `feet` is the height of the feet above the ground (same scale as `walker.h`, the floor under them); `air` says they are off it. */
export type Body = {
  walker: Walker;
  v: Vec;
  feet: number;
  vz: number;
  air: boolean;
  /** Time left (s) in which a jump may still start after leaving the floor without one. */
  coyote: number;
  /** Time left (s) in which an earlier jump press is still waiting for the floor. */
  buffer: number;
  /** Metres walked on the floor (drives the head bob). */
  travelled: number;
  /** The fastest landing (m/s) since the caller last zeroed it: what the landing dip reads. */
  impact: number;
};

/** What the person is asking for this frame. `jump` is a fresh press (an edge, not a held key); `canJump` false ignores it (a lift ride, a ladder). `eye` is the eye height (m). */
export type Drive = { intent: Intent; yaw: number; jump: boolean; eye: number; canJump?: boolean };

const STILL: Vec = { x: 0, y: 0 };

/** A body standing on the floor at a walker's spot. */
export const bodyAt = (walker: Walker): Body => ({
  walker,
  v: STILL,
  feet: walker.h,
  vz: 0,
  air: false,
  coyote: 0,
  buffer: 0,
  travelled: 0,
  impact: 0,
});

/** The highest the feet may rise on this storey before the head meets the ceiling (stairs between storeys have no ceiling over them). */
export const feetCeiling = (world: WalkWorld, w: Walker, eye: number): number =>
  w.ramp !== null ? Infinity : ceilingOf(world, w.level) - FLOOR_T - eye - HEAD_CLEAR;

/** One tick of `dt` seconds. */
export function stepBody(world: WalkWorld, b: Body, d: Drive, dt: number): Body {
  const asked = d.intent.forward !== 0 || d.intent.strafe !== 0;
  const buffer = d.jump ? BUFFER_S : Math.max(0, b.buffer - dt);
  // nothing to do for a person standing still on the floor with no press waiting: the common case costs nothing
  if (!b.air && !asked && buffer === 0 && b.v.x === 0 && b.v.y === 0) return { ...b, buffer };

  let v = approach(b.v, wishVelocity(d.intent, d.yaw), dt, b.air ? AIR_CONTROL : 1);
  if (!b.air && !asked && Math.hypot(v.x, v.y) < 0.02) v = STILL;

  let { air, vz, feet, coyote } = b;
  let spent = buffer;
  coyote = air ? Math.max(0, coyote - dt) : COYOTE_S;
  const roomToRise = feetCeiling(world, b.walker, d.eye) - feet;
  if (spent > 0 && (!air || coyote > 0) && d.canJump !== false) {
    spent = 0; // the press is used up whether or not there was room to rise
    if (roomToRise >= MIN_RISE) [vz, air, coyote] = [JUMP_SPEED, true, 0];
  }
  if (air) {
    feet += vz * dt - 0.5 * GRAVITY * dt * dt; // exact for constant gravity
    vz = Math.max(vz - GRAVITY * dt, -MAX_FALL);
  }

  const walker = stepWalker(world, b.walker, v.x * dt, v.y * dt, air ? feet : b.walker.h);
  const moved = Math.hypot(walker.x - b.walker.x, walker.y - b.walker.y);
  let impact = b.impact;
  if (!air) feet = walker.h;
  else if (feet <= walker.h) {
    impact = Math.max(impact, vz < 0 ? -vz : 0); // a rise into a ledge lands without impact
    [feet, vz, air] = [walker.h, 0, false];
  } else if (vz > 0 && feet > feetCeiling(world, walker, d.eye)) {
    feet = Math.max(walker.h, feetCeiling(world, walker, d.eye)); // the head meets the ceiling: the rise stops
    vz = 0;
  }
  return {
    walker,
    v,
    feet,
    vz,
    air,
    coyote,
    buffer: spent,
    travelled: air ? b.travelled : b.travelled + moved,
    impact,
  };
}

/** A frame: `acc` is the time not yet spent from earlier frames (carry it over). The press (`jump`) is given to the first tick only. */
export function stepFrame(
  world: WalkWorld,
  body: Body,
  acc: number,
  dt: number,
  drive: Drive,
): { body: Body; acc: number } {
  let b = body;
  let left = acc + dt;
  let press = drive.jump;
  while (left >= TICK) {
    b = stepBody(world, b, { ...drive, jump: press }, TICK);
    press = false;
    left -= TICK;
  }
  if (press) b = { ...b, buffer: BUFFER_S }; // no tick ran this frame: the press waits for the next
  return { body: b, acc: left };
}
