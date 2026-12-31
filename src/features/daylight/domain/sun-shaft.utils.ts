// Sun shafts through a window or a glazed door: the light volume (a prism) the opening lets into the room, from the sun's real direction. Pure maths, no three: the 3D side
// is src/features/daylight/presentation/shafts.tsx. Everything is in the opening's own frame: x along the wall, y up from the floor, z into the room.
export type V3 = readonly [number, number, number];
type Pt = { x: number; y: number };

/** The sun must shine at least this much into the face of the opening (sine of the angle to the glass plane) and down at least this much. */
const MIN_INTO = 0.08;
const MIN_DOWN = 0.05;
/** A beam never reaches further than this (m) across the floor: a low sun would otherwise draw a shaft through the whole house. */
export const MAX_REACH = 6;
/** The beam starts this far in front of the wall's middle (m) when it looks for the next wall, so its own wall is behind it. */
const START_OFFSET = 0.25;

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * The direction the sunlight travels inside the opening's frame, or null when this opening gets no sun: the sun is behind the glass (on the room's side), grazing it, or at the
 * horizon. `sunDir` is the unit vector from the flat towards the sun (live.sunDir); `xAxis` and `zAxis` are the opening's local x and +z axes in world space (a mirrored
 * wall side flips `zAxis`, which is exactly what is wanted).
 */
export function shaftTravel(sunDir: V3, xAxis: V3, zAxis: V3): V3 | null {
  const t: V3 = [-sunDir[0], -sunDir[1], -sunDir[2]];
  const x = dot(t, xAxis);
  const z = dot(t, zAxis);
  const y = t[1];
  if (z < MIN_INTO || y > -MIN_DOWN) return null;
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
}

/** Direction in 1/32 steps: the beam is rebuilt only when this changes (a creeping sun must not rebuild its geometry every frame). */
export const travelKey = (d: V3 | null): string =>
  d ? `${Math.round(d[0] * 32)}:${Math.round(d[1] * 32)}:${Math.round(d[2] * 32)}` : 'none';

/** 0 when the sun grazes the glass, 1 from about 17 degrees on: the beam fades in as the sun swings round to an opening, so it never pops. */
export const incidence = (dir: V3): number => {
  const t = Math.min(1, Math.max(0, (dir[2] - MIN_INTO) / (0.3 - MIN_INTO)));
  return t * t * (3 - 2 * t);
};

/**
 * How far (m, horizontally) from `origin` along `dir` (plan x and y, unit or not) the first wall stands, at most `max`. Walls are their centre lines; the caller passes the
 * walls of the opening's storey. The beam starts a little in front of its own wall, so that wall is not found.
 */
export function wallReach(
  walls: readonly { a: Pt; b: Pt }[],
  origin: Pt,
  dir: Pt,
  max = MAX_REACH,
): number {
  const len = Math.hypot(dir.x, dir.y);
  if (len < 1e-9) return max;
  const dx = dir.x / len;
  const dz = dir.y / len;
  const ox = origin.x + dx * START_OFFSET;
  const oz = origin.y + dz * START_OFFSET;
  let best = max - START_OFFSET;
  for (const w of walls) {
    const ex = w.b.x - w.a.x;
    const ez = w.b.y - w.a.y;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue; // parallel to the beam
    const ax = w.a.x - ox;
    const az = w.a.y - oz;
    const t = (ax * ez - az * ex) / den;
    const u = (ax * dz - az * dx) / den;
    if (t > 1e-3 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best + START_OFFSET;
}

/** Length along the direction of the beam leaving a point at height `y`: down to the floor, but no further than `reach` metres across it. */
export function beamLength(y: number, dir: V3, reach: number): number {
  const horizontal = Math.hypot(dir[0], dir[2]);
  return Math.max(0, Math.min(y / -dir[1], reach / horizontal));
}

/** The prism: the four corners of the glass (bottom left, bottom right, top right, top left; z = 0) and where each ends, down at the floor or at the next wall. */
export function prismCorners(
  w: number,
  sill: number,
  top: number,
  dir: V3,
  reach: number,
): { near: V3[]; far: V3[] } {
  const near: V3[] = [
    [-w / 2, sill, 0],
    [w / 2, sill, 0],
    [w / 2, top, 0],
    [-w / 2, top, 0],
  ];
  const far = near.map((p): V3 => {
    const l = beamLength(p[1], dir, reach);
    return [p[0] + dir[0] * l, p[1] + dir[1] * l, p[2] + dir[2] * l];
  });
  return { near, far };
}

/** Vertices of the four side faces (bottom, right, top, left), four each: 16 positions. Each face runs from the glass (`PRISM_S` 0) to its far end (1). */
export function prismPositions(c: { near: V3[]; far: V3[] }): Float32Array {
  const out = new Float32Array(16 * 3);
  let o = 0;
  for (let f = 0; f < 4; f++) {
    const i = f;
    const j = (f + 1) % 4;
    for (const p of [c.near[i], c.near[j], c.far[j], c.far[i]]) {
      out[o++] = p[0];
      out[o++] = p[1];
      out[o++] = p[2];
    }
  }
  return out;
}
/** Distance along the beam, 0 at the glass and 1 at the far end, for each of the 16 vertices. */
export const PRISM_S = new Float32Array(Array.from({ length: 16 }, (_, i) => (i % 4 < 2 ? 0 : 1)));
export const PRISM_INDEX: number[] = Array.from({ length: 4 }, (_, f) => f * 4).flatMap((b) => [
  b,
  b + 1,
  b + 2,
  b,
  b + 2,
  b + 3,
]);

/**
 * Where the light lands on the floor: the four corners (x, z; floor height) of the sunlit patch, a parallelogram, or null when the sun's light never reaches the floor on
 * this side of the next wall. A wall closer than the glass's top edge cuts the patch short.
 */
export function floorPatch(
  w: number,
  sill: number,
  top: number,
  dir: V3,
  reach: number,
): [number, number][] | null {
  const hx = dir[0] / -dir[1];
  const hz = dir[2] / -dir[1];
  const run = Math.hypot(hx, hz); // metres across the floor per metre of drop
  if (reach < run * sill) return null;
  const yTop = Math.min(top, reach / run);
  const at = (x: number, y: number): [number, number] => [x + hx * y, hz * y];
  return [at(-w / 2, sill), at(w / 2, sill), at(w / 2, yTop), at(-w / 2, yTop)];
}

/** Beam brightness at full strength, the share of the lamps' window glow next to the sun's, and the brightness of the dust motes in the sun's beam (they show where the real rays draw the beam). */
export const GLOW_SHARE = 0.5;
export const MAX_OPACITY = 1.5;
export const PATCH_OPACITY = 0.32;
export const MOTE_OPACITY = 0.7;

/**
 * How bright the beam, its dust motes and the floor patch are. `sun` is the live sun's shaft strength (already dimmed by cloud), `glow` the opening's lamp glow (0..1), `air`
 * the haze gain (`sunShaftGain`). With the real rays on (`realRays`) they draw the sun's own beams, so the beam carries the lamps' glow only (the motes still show in the sun's
 * beam); a lowered wall (`cutaway`) would leave the beam hanging in mid air, so there is none.
 */
export function shaftLevels(p: {
  sun: number;
  glow: number;
  air: number;
  realRays: boolean;
  cutaway: boolean;
}): { beam: number; motes: number; patch: number } {
  const lamps = p.glow * GLOW_SHARE;
  const beam = p.cutaway ? 0 : Math.max(lamps, p.realRays ? 0 : p.sun) * p.air * MAX_OPACITY;
  const motes = p.cutaway ? 0 : Math.max(lamps, p.sun) * p.air * MOTE_OPACITY;
  return { beam, motes, patch: Math.max(lamps, p.sun) * PATCH_OPACITY };
}
