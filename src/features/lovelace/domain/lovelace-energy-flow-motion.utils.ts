import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// How power becomes motion: how thick a flow line is, how many particles travel it, how fast and how big they are. Power is compared to a reference power so a lamp looks small
// and a car charger big; the scale is a square root so small flows stay visible. Speeds and counts snap to a few steps so a reading that wobbles does not restart animations.
// Pure.

export const AUTO_REFERENCE_FLOOR_W = 3000;
export const FLOW_STEPS = 8;

/** The power that counts as "full scale": the configured `max_power`, else the biggest reading with headroom (never below 3 kW so a quiet house does not look busy). */
export function referencePower(
  configured: number | undefined,
  readings: readonly number[],
): number {
  if (configured && configured > 0) return configured;
  return Math.max(AUTO_REFERENCE_FLOOR_W, 1.25 * Math.max(0, ...readings.map(Math.abs)));
}

/** 0..1 for a power against the reference (square root, so 25% of the power is 50% of the scale). */
export const flowFraction = (w: number, reference: number): number =>
  reference > 0 ? clamp(Math.sqrt(Math.abs(w) / reference), 0, 1) : 0;

/** The fraction snapped to one of `FLOW_STEPS` levels (1..FLOW_STEPS for any flow above zero, 0 for none). */
export function flowLevel(w: number, reference: number, idleW: number): number {
  if (Math.abs(w) <= idleW) return 0;
  return Math.max(1, Math.ceil(flowFraction(w, reference) * FLOW_STEPS));
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const levelT = (level: number): number => (level <= 0 ? 0 : (level - 1) / (FLOW_STEPS - 1));

/** Line thickness in px for a level. */
export const lineWidth = (level: number): number =>
  level <= 0 ? 1.5 : +lerp(2, 7, levelT(level)).toFixed(2);

/** Particle diameter in px for a level, times the user's size factor. */
export const particleDiameter = (level: number, sizeFactor = 1): number =>
  +(lerp(3.2, 6.6, levelT(level)) * sizeFactor).toFixed(2);

/** Particles per flow: more power, more dots; spread by the path length (about one dot per 46 px at the lowest level), never above `perFlowCap`. */
export function particleCount(
  level: number,
  pathLength: number,
  density = 1,
  perFlowCap = 10,
): number {
  if (level <= 0 || pathLength <= 0) return 0;
  const byLength = pathLength / lerp(54, 26, levelT(level));
  return clamp(Math.round(byLength * density), 1, perFlowCap);
}

/** Seconds a particle needs for the whole path: faster for more power (about 60 to 200 px per second), scaled by the user's speed. */
export function travelSeconds(level: number, pathLength: number, speed = 1): number {
  const pxPerSecond = lerp(60, 200, levelT(level)) * clamp(speed, 0.1, 5);
  return +clamp(pathLength / pxPerSecond, 0.6, 24).toFixed(2);
}

/** Cuts the particle counts of all flows so the total stays within `cap`: every flow keeps at least one while the cap allows, the busiest ones lose dots first. */
export function capParticles(counts: readonly number[], cap: number): number[] {
  const out = counts.map((c) => Math.max(0, Math.round(c)));
  if (cap <= 0) return out.map(() => 0);
  let total = out.reduce((a, b) => a + b, 0);
  while (total > cap) {
    let at = -1;
    for (let i = 0; i < out.length; i++) if (out[i] > 1 && (at < 0 || out[i] > out[at])) at = i;
    if (at < 0) {
      // every flow has one dot: drop the last flows
      const last = out
        .map((c, i) => (c > 0 ? i : -1))
        .filter((i) => i >= 0)
        .pop();
      if (last === undefined) break;
      out[last] = 0;
    } else out[at]--;
    total--;
  }
  return out;
}

/** The negative animation delays that spread `count` particles evenly over one trip of `seconds`, so the flow looks full from the first frame. */
export const particleDelays = (count: number, seconds: number): number[] =>
  Array.from({ length: count }, (_, i) => +(-(i / Math.max(1, count)) * seconds).toFixed(3));
