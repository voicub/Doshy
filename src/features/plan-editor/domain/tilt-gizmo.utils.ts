// The two tilt handles of the selected piece: a pitch arc and a roll arc, upright half circles round its base centre (the pivot, see src/features/plans/domain/item-tilt.utils.ts).
// Pure maths on the pointer ray, like the yaw ring (gizmo-pick.utils.ts): where an arc is, whether a ray hits it, and the angle a ray sweeps in its plane.
import { normDeg } from '@/features/plans/domain/item-tilt.utils';
import type { Ray } from './pick-entry.utils';

export type TiltAxis = 'pitch' | 'roll';
type V = [number, number, number];

const DEG = Math.PI / 180;
/** The arc reaches this many degrees either side of straight up. */
export const TILT_ARC = 100;
/** A ray this close to parallel with the arc's plane cannot be read: the handle is seen edge on. */
const EDGE_ON = 0.12;

/** The pivot of the handles (plan x, z, height in world metres), the piece's yaw and pitch (degrees) and the arc radius (m). */
export type TiltRing = { x: number; y: number; z: number; rot: number; rx: number; radius: number };

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The plane of an arc as a right handed frame: `u` and `v` span it, `n` (= u x v) is the axis the piece turns about. The angle of a point in the plane, atan2(p.v, p.u), grows
 * with the piece's turn: with `rx` for pitch (axis: the piece's x), with `-rz` for roll (axis: the piece's z after its pitch). So the arc follows the piece's own axes.
 */
export function ringFrame(axis: TiltAxis, rot: number, rx: number): { u: V; v: V; n: V } {
  const c = Math.cos(rot * DEG);
  const s = Math.sin(rot * DEG);
  const right: V = [c, 0, s];
  const front: V = [-s, 0, c];
  const up: V = [0, 1, 0];
  if (axis === 'pitch') return { u: up, v: front, n: right };
  const a = rx * DEG;
  return {
    u: right,
    v: [front[0] * Math.sin(a), Math.cos(a), front[2] * Math.sin(a)],
    n: [front[0] * Math.cos(a), -Math.sin(a), front[2] * Math.cos(a)],
  };
}
/** The ring of a piece: pivot at its base centre (`floor` = the surface height under it), radius reaching past its footprint and half its height, plus `gap` metres. */
export function tiltRingOf(
  it: {
    x: number;
    y: number;
    w: number;
    d: number;
    h: number;
    rot: number;
    rx?: number;
    elev?: number;
  },
  floor: number,
  gap: number,
): TiltRing {
  return {
    x: it.x,
    y: floor + (it.elev ?? 0),
    z: it.y,
    rot: it.rot,
    rx: it.rx ?? 0,
    radius: Math.max(it.h / 2, Math.hypot(it.w, it.d) / 2) + gap,
  };
}

/** Angle (radians, in the frame's plane) of the world-up direction: the middle of the drawn arc. */
export function arcMiddle(f: { u: V; v: V }): number {
  const up: V = [0, 1, 0];
  return Math.atan2(dot(up, f.v), dot(up, f.u));
}

const wrap = (rad: number) => Math.atan2(Math.sin(rad), Math.cos(rad));

/** Where the ray meets the plane of the ring (a point relative to the ring's pivot), or null when it is edge on or behind the eye. */
function inPlane(ray: Ray, r: TiltRing, n: V): V | null {
  const d: V = [ray.d.x, ray.d.y, ray.d.z];
  const len = Math.hypot(...d) || 1;
  const along = dot(d, n) / len;
  if (Math.abs(along) < EDGE_ON) return null;
  const w: V = [r.x - ray.o.x, r.y - ray.o.y, r.z - ray.o.z];
  const t = dot(w, n) / (dot(d, n) || 1);
  if (t < 0) return null;
  return [ray.o.x + d[0] * t - r.x, ray.o.y + d[1] * t - r.y, ray.o.z + d[2] * t - r.z];
}

/** Which arc of the ring is under the ray (within `band` metres across the arc), if any. Pitch is tested first. */
export function tiltArcAt(ray: Ray, r: TiltRing, band: number): TiltAxis | null {
  for (const axis of ['pitch', 'roll'] as const) {
    const f = ringFrame(axis, r.rot, r.rx);
    const p = inPlane(ray, r, f.n);
    if (!p) continue;
    if (Math.abs(Math.hypot(...p) - r.radius) > band) continue;
    const at = Math.atan2(dot(p, f.v), dot(p, f.u));
    if (Math.abs(wrap(at - arcMiddle(f))) <= TILT_ARC * DEG) return axis;
  }
  return null;
}

/** The angle (degrees) the ray sweeps in the arc's plane, or null when that plane is seen edge on. */
export function tiltSweep(ray: Ray, r: TiltRing, axis: TiltAxis): number | null {
  const f = ringFrame(axis, r.rot, r.rx);
  const p = inPlane(ray, r, f.n);
  return p ? Math.atan2(dot(p, f.v), dot(p, f.u)) / DEG : null;
}

/**
 * The stored angle (`rx`, or `rz`) a drag gives: the piece turns by the angle the pointer swept since the grab (pitch follows the sweep, roll runs the other way), snapped to
 * `step` degrees (0 = free), in [-180, 180).
 */
export function dragTilt(
  axis: TiltAxis,
  start: number,
  startSweep: number,
  nowSweep: number,
  step: number,
): number {
  const swept = ((nowSweep - startSweep + 540) % 360) - 180;
  const raw = start + (axis === 'pitch' ? swept : -swept);
  return normDeg(step > 0 ? Math.round(raw / step) * step : raw);
}
