// Pose and idle animation of an animal. Pure and allocation-free per frame.
import type { Behaviour } from '@/features/ambient/domain/critter-behaviour.constants';
import type { CritterState, Cfg } from '@/features/ambient/domain/critter-step.utils';
import { clamp } from '@/core/utils/math-util.utils';
import type { Bone, CritterSpec } from '@/features/ambient/domain/critters.utils';

/** Hash of two integers to [0, 1). */
const h01 = (a: number, b: number) => {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};

/** A once-per-`period` event: a smooth 0..1..0 bump of length `dur` that starts at a hashed moment in each cell and fires with probability `p`. */
function bump(t: number, period: number, dur: number, seed: number, p = 1): number {
  const u = t / period;
  const cell = Math.floor(u);
  if (p < 1 && h01(cell, seed + 1) >= p) return 0;
  const k = (u - cell) * period - h01(cell, seed) * (period - dur);
  if (k < 0 || k > dur) return 0;
  const s = Math.sin((Math.PI * k) / dur);
  return s * s;
}

/** Layout of the array `animate` fills: 8 body numbers, then rx, ry, rz, sy per bone. */
export const BODY_N = 8;
export const BONE_N = 4;
/** Number of floats `animate` writes for a spec. */
export const outSize = (spec: CritterSpec) => BODY_N + BONE_N * spec.bones.length;
// body slots
export const O_RX = 0; // pose tilt about x
export const O_Y = 1; // pose lift (negative = sunk)
export const O_Z = 2; // pose shift along z that keeps the tilt pivot on the hip
export const O_BOB = 3;
export const O_ROLL = 4;
export const O_BREATH = 5; // body scale y
export const O_PITCH = 6; // extra nose up/down while moving
const O_SPARE = 7;

/** Leg angle and length scale for a pose weight pair. */
function legPose(spec: CritterSpec, bone: Bone, sit: number, lie: number): [number, number] {
  const front = bone.role === 'legFL' || bone.role === 'legFR';
  const [hy, hz] = spec.hip;
  const y0 = bone.pivot[1];
  const z0 = bone.pivot[2];
  const th = spec.sitPitch;
  let rx = 0;
  let sy = 1;
  if (sit > 0) {
    if (spec.sitPitch > 0) {
      if (front) {
        const y1 = hy + (y0 - hy) * Math.cos(th) + (z0 - hz) * Math.sin(th) - spec.sitDrop;
        rx += th * sit;
        sy += (clamp(y1 / y0, 0.5, 1.7) - 1) * sit;
      } else {
        rx += (-1.25 + th) * sit;
        sy += (0.55 - 1) * sit;
      }
    } else sy += (0.12 - 1) * sit; // birds and hooved animals fold their legs away
  }
  if (lie > 0) {
    const l = 0.55;
    const y1 = y0 - spec.lieDrop;
    const a = Math.acos(clamp(y1 / (y0 * l), 0, 1));
    rx += (front ? -a : a) * lie;
    sy += (l - 1) * lie;
  }
  return [rx, sy];
}

/** Body slots: tilt about the hip, gait bob / roll / pitch, breathing. Allocation-free. */
function bodySlots(
  spec: CritterSpec,
  b: Behaviour,
  s: CritterState,
  out: Float32Array | number[],
  calm: boolean,
  tt: number,
  ph: number,
  walkK: number,
  asleep: boolean,
) {
  const th = spec.sitPitch * s.sit;
  const [hy, hz] = spec.hip;
  // tilt about the hip: rotation by -th about x, so the front rises
  const ca = Math.cos(-th);
  const sa = Math.sin(-th);
  out[O_RX] = -th;
  out[O_Y] = hy - (hy * ca - hz * sa) - spec.sitDrop * s.sit - spec.lieDrop * s.lie;
  out[O_Z] = hz - (hy * sa + hz * ca);
  const gaitS = Math.sin(s.phase);
  out[O_BOB] = walkK * (b.gait === 'hop' ? b.bob * Math.max(0, gaitS) : b.bob * Math.abs(gaitS));
  out[O_ROLL] = walkK * (b.gait === 'strut' ? 0.05 * gaitS : 0);
  out[O_PITCH] = walkK * (b.gait === 'hop' ? 0.25 * Math.cos(s.phase) : 0);
  out[O_BREATH] = calm ? 1 : 1 + (asleep ? 0.02 : 0.012) * Math.sin(tt * (asleep ? 1.3 : 2.2) + ph);
  out[O_SPARE] = 0;
}

/** Head tilt shared by every head: dip to sniff / graze / peck while foraging, bob when strutting, nod off when asleep, stay up while the body tilts. */
function headTilt(
  spec: CritterSpec,
  b: Behaviour,
  s: CritterState,
  calm: boolean,
  tt: number,
  ph: number,
  walkK: number,
  foraging: boolean,
  asleep: boolean,
): number {
  let headRx = 0;
  if (foraging) {
    if (b.forage === 'peck') headRx = 0.95 * Math.pow(0.5 + 0.5 * Math.sin(tt * 13 + ph), 2);
    else if (b.forage === 'graze') headRx = 0.95;
    else headRx = 0.65 + 0.1 * Math.sin(tt * 7 + ph);
  } else if (!calm && b.gait === 'strut') headRx = 0.18 * walkK * Math.sin(s.phase * 2);
  if (asleep) headRx = 0.5;
  if (spec.sitPitch > 0) headRx += spec.sitPitch * s.sit * 0.9; // keep the head up while the body tilts
  return headRx;
}

/** Tail sway about the vertical axis (every tail but a hoofed animal's hanging one). */
function tailYaw(
  spec: CritterSpec,
  b: Behaviour,
  s: CritterState,
  tt: number,
  ph: number,
  walkK: number,
  asleep: boolean,
  excited: number,
): number {
  if (b.gait === 'strut') return 0.15 * Math.sin(tt * 1.1 + ph) + 0.1 * walkK * Math.sin(s.phase);
  if (spec.kind === 'cat') return 0.35 * Math.sin(tt * 1.3 + ph) * (asleep ? 0.2 : 1);
  return (
    b.wag * (asleep ? 0.05 : excited) * 0.7 * Math.sin(tt * 9 + ph) +
    0.15 * walkK * Math.sin(s.phase)
  );
}

/** Extra leg swing while walking: diagonal pairs when it has four legs, opposite sides for two, a bounding spring for hoppers. */
function legSwing(
  spec: CritterSpec,
  b: Behaviour,
  bone: Bone,
  s: CritterState,
  walkK: number,
): number {
  const front = bone.role === 'legFL' || bone.role === 'legFR';
  const left = bone.role === 'legFL' || bone.role === 'legBL';
  let a: number;
  if (b.gait === 'hop') a = front ? 0.9 * Math.sin(s.phase + 0.5) : -1.1 * Math.sin(s.phase);
  else if (spec.bones.some((x) => x.role === 'legBL'))
    a = Math.sin(s.phase + (front === left ? 0 : Math.PI)); // trot: diagonal pairs
  else a = Math.sin(s.phase + (left ? 0 : Math.PI));
  return walkK * b.swing * a * (1 - s.sit - s.lie);
}

/**
 * Write the pose and idle animation of an animal into `out` (see the O_* slots, then 4 numbers per bone). `calm` = reduced motion:
 * only the pose, no movement. Allocation-free.
 */
export function animate(
  spec: CritterSpec,
  c: Cfg,
  s: CritterState,
  t: number,
  out: Float32Array | number[],
  calm: boolean,
): void {
  const b = c.b;
  const sit = s.sit;
  const lie = s.lie;
  const asleep = s.mood === 'sleep';
  const ph = s.seed * 0.0137;
  const tt = t + s.seed * 0.01;
  const walkK = calm ? 0 : s.walk;
  bodySlots(spec, b, s, out, calm, tt, ph, walkK, asleep);
  const foraging = s.mood === 'forage' && !calm;
  const idleish = !calm && s.mood !== 'walk' && !asleep;
  // head: look around while idle, dip to sniff / graze / peck while foraging, bob when walking
  const look = idleish
    ? (0.5 * Math.sin(tt * 0.37 + ph) + 0.2 * Math.sin(tt * 0.91 + ph * 2)) *
      (1 - 0.7 * (sit + lie))
    : 0;
  const headRx = headTilt(spec, b, s, calm, tt, ph, walkK, foraging, asleep);
  const flickL = calm ? 0 : bump(tt, 7, 0.35, s.seed, 0.8);
  const flickR = calm ? 0 : bump(tt, 8, 0.35, s.seed + 7, 0.8);
  const blink = calm ? 0 : asleep ? 1 : bump(tt, 4.2, 0.22, s.seed + 3);
  const excited = 0.35 + 0.65 * bump(tt, 11, 6, s.seed + 5, 0.7);
  const flap =
    calm || b.gait !== 'strut' || s.mood === 'walk' ? 0 : bump(tt, 40, 1.1, s.seed + 9, 0.5);
  for (let i = 0; i < spec.bones.length; i++) {
    const bone = spec.bones[i];
    const o = BODY_N + i * BONE_N;
    let rx = 0;
    let ry = 0;
    let rz = 0;
    let sy = 1;
    switch (bone.role) {
      case 'head': {
        const k = i * 1.9; // a group of chicks has several heads: each on its own beat
        rx =
          foraging && b.forage === 'peck'
            ? 0.95 * Math.pow(0.5 + 0.5 * Math.sin(tt * 13 + ph + k), 2)
            : headRx;
        ry = look * Math.cos(k);
        break;
      }
      case 'tail':
        if (!calm) {
          // a hanging tail swishes about its root, not about the vertical
          if (spec.kind === 'hoof' && b.gait !== 'strut')
            rz = 0.45 * Math.sin(tt * 2 + ph) * bump(tt, 9, 4, s.seed + 11, 0.8);
          else ry = tailYaw(spec, b, s, tt, ph, walkK, asleep, excited);
        }
        rx = sit * 0.25;
        break;
      case 'earL':
        rz = 0.35 * flickL;
        break;
      case 'earR':
        rz = -0.35 * flickR;
        break;
      case 'eyes':
        sy = 1 - 0.9 * blink;
        break;
      case 'wingL':
        rz = flap * 0.9 * Math.sin(tt * 30) + (asleep ? 0 : 0.04 * Math.sin(tt * 1.7 + ph));
        break;
      case 'wingR':
        rz = -flap * 0.9 * Math.sin(tt * 30) - (asleep ? 0 : 0.04 * Math.sin(tt * 1.7 + ph));
        break;
      default: {
        // a leg
        const [pr, ps] = legPose(spec, bone, sit, lie);
        rx = pr;
        sy = ps;
        if (walkK > 0) rx += legSwing(spec, b, bone, s, walkK);
      }
    }
    out[o] = rx;
    out[o + 1] = ry;
    out[o + 2] = rz;
    out[o + 3] = sy;
  }
}
