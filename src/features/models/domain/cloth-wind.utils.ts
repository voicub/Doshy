import type { Air, Collider } from './cloth-sim.utils';

/**
 * What blows on a model curtain and what it hangs against (docs/curtains.md): pure functions of plain data, so the scene only has to gather the numbers. Directions and boxes
 * are turned into the piece's own frame (x across, z toward the room; `rotDeg` is the item's `rot`: local (x, z) goes to the plan as (x cos r - z sin r, x sin r + z cos r)).
 */
const DEG = Math.PI / 180;

/** How far a draught from an open window reaches, and a fan's breeze. */
export const DRAUGHT_REACH = 2.5;
export const FAN_REACH = 4;
/** Air speed (m/s) at the cloth of a source at full strength. */
export const DRAUGHT_MS = 1.6;
export const FAN_MS = 2.2;
const OUTDOOR_REF = 8; // m/s of outdoor wind that blows a draught at full strength
const MAX_AIR = 4;

export type Pt = { x: number; y: number };

/** A plan vector (x, y) as the piece sees it (`rotDeg` turn of the item). */
export function toLocal(rotDeg: number, px: number, py: number): { x: number; z: number } {
  const r = rotDeg * DEG;
  return { x: Math.cos(r) * px + Math.sin(r) * py, z: -Math.sin(r) * px + Math.cos(r) * py };
}

/** One push of air, already in the piece's frame: the unit direction it moves toward (dx, dz), its speed in m/s, and how gusty it is (0..1). */
export type AirSource = { dx: number; dz: number; ms: number; gusty: number };

export type WindInput = {
  at: Pt;
  rotDeg: number;
  /** Windows and doors with a contact sensor that says open, in the plan, with the unit vector pointing from outside to inside (a draught moves that way). */
  openings: readonly { at: Pt; inward: Pt }[];
  /** Fans that run in the curtain's room: their position (the room's centre for a fan that has no piece) and speed 0..1. */
  fans: readonly { at: Pt; speed: number }[];
};

const falloff = (d: number, reach: number) => Math.max(0, 1 - d / reach) ** 2;

/** How exposed the curtain is to the outdoors, 0..1: the nearest open window or door. The outdoor wind only blows while this is above zero. */
export function exposureOf(i: Pick<WindInput, 'at' | 'openings'>): number {
  let best = 0;
  for (const o of i.openings)
    best = Math.max(best, falloff(Math.hypot(o.at.x - i.at.x, o.at.y - i.at.y), DRAUGHT_REACH));
  return best;
}

/** The sources that blow on a curtain whatever the weather: a draught per open window or door in reach, a breeze per running fan. Empty when nothing does. */
export function airSources(i: WindInput): AirSource[] {
  const out: AirSource[] = [];
  for (const o of i.openings) {
    const f = falloff(Math.hypot(o.at.x - i.at.x, o.at.y - i.at.y), DRAUGHT_REACH);
    if (f <= 0) continue;
    const d = toLocal(i.rotDeg, o.inward.x, o.inward.y);
    out.push({ dx: d.x, dz: d.z, ms: DRAUGHT_MS * f, gusty: 0.5 });
  }
  for (const f of i.fans) {
    const dx = i.at.x - f.at.x;
    const dy = i.at.y - f.at.y;
    const dist = Math.hypot(dx, dy);
    const k = falloff(dist, FAN_REACH) * Math.min(1, Math.max(0, f.speed));
    if (k <= 0) continue;
    const d = toLocal(i.rotDeg, dx / (dist || 1), dy / (dist || 1));
    out.push({ dx: d.x, dz: d.z, ms: FAN_MS * k, gusty: 0.15 });
  }
  return out;
}

/**
 * The outdoor wind through an open window as one more source, written into `out` (no allocation): `wind` m/s and `gust` 0..1 from the sky, `dirX`, `dirZ` the unit direction it
 * blows toward in the plan, `exposure` from `exposureOf`. Zero speed in calm air or with every window shut.
 */
export function outdoorSource(
  out: AirSource,
  wind: { ms: number; gust: number; dirX: number; dirZ: number },
  exposure: number,
  rotDeg: number,
): AirSource {
  const calm = exposure <= 0 || wind.ms <= 0.2;
  const r = rotDeg * DEG; // the same turn as toLocal, without the object it returns (this runs every frame)
  out.dx = Math.cos(r) * wind.dirX + Math.sin(r) * wind.dirZ;
  out.dz = -Math.sin(r) * wind.dirX + Math.cos(r) * wind.dirZ;
  out.ms = calm
    ? 0
    : Math.min(MAX_AIR, (wind.ms / OUTDOOR_REF) * DRAUGHT_MS * 2) * Math.sqrt(exposure);
  out.gusty = Math.min(1, 0.4 + wind.gust);
  return out;
}

/** The air at time `t` seconds: the sum of the sources, each swelling and fading in its own slow gusts (`seed` keeps two curtains out of step). Writes into `out`. */
export function airAt(sources: readonly AirSource[], t: number, seed: number, out: Air): Air {
  let x = 0;
  let z = 0;
  let flutter = 0;
  for (let k = 0; k < sources.length; k++) {
    const s = sources[k];
    const g =
      1 +
      s.gusty *
        (0.55 * Math.sin(t * 0.9 + seed + k) + 0.3 * Math.sin(t * 2.3 + seed * 1.7 + k * 2));
    x += s.dx * s.ms * g;
    z += s.dz * s.ms * g;
    flutter = Math.max(flutter, s.gusty);
  }
  const speed = Math.hypot(x, z);
  const k = speed > MAX_AIR ? MAX_AIR / speed : 1;
  out.x = x * k;
  out.y = 0;
  out.z = z * k;
  out.flutter = flutter;
  return out;
}

/** A piece in the plan that may be something to drape over. */
export type Obstacle = { at: Pt; rotDeg: number; w: number; d: number; y0: number; y1: number };

const NEAR = 1.5;
const MAX_COLLIDERS = 4;
const MIN_HEIGHT = 0.15; // a rug lies flat and is no obstacle

/**
 * The few boxes the cloth hangs against: the obstacles within NEAR metres of the curtain's centre that stand in front of its wall and rise above MIN_HEIGHT, nearest first,
 * at most MAX_COLLIDERS, in the piece's frame. `curtain` is the item (`at`, `rotDeg`, its depth `d` and height `h`, `elev`).
 */
export function pickColliders(
  curtain: { at: Pt; rotDeg: number; w: number; d: number; h: number; elev: number },
  obstacles: readonly Obstacle[],
): Collider[] {
  const picked = obstacles
    .map((o) => {
      const rel = toLocal(curtain.rotDeg, o.at.x - curtain.at.x, o.at.y - curtain.at.y);
      return { o, rel, dist: Math.hypot(rel.x, rel.z) };
    })
    .filter(({ o, rel, dist }) => {
      const high = o.y1 - o.y0 >= MIN_HEIGHT;
      const reaches = o.y1 > curtain.elev && o.y0 < curtain.elev + curtain.h; // stands in the cloth's height
      const ahead = rel.z + Math.max(o.w, o.d) > -curtain.d / 2; // not behind the wall
      return dist <= NEAR + Math.max(o.w, o.d) / 2 && high && reaches && ahead;
    })
    .sort((a, b) => a.dist - b.dist)
    .slice(0, MAX_COLLIDERS);
  return picked.map(({ o, rel }) => {
    const turn = (o.rotDeg - curtain.rotDeg) * DEG;
    return {
      cx: rel.x,
      cz: rel.z,
      hx: o.w / 2,
      hz: o.d / 2,
      cos: Math.cos(turn),
      sin: Math.sin(turn),
      y0: o.y0 - curtain.elev,
      y1: o.y1 - curtain.elev,
    };
  });
}
