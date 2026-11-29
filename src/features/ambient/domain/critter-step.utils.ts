// The world an animal moves in and its mood state machine. Pure; src/features/ambient/domain/critter-animate.utils.ts turns the state into a pose.
import type { Behaviour } from '@/features/ambient/domain/critter-behaviour.constants';
import type { CritterSpec, Pose } from '@/features/ambient/domain/critters.utils';
import { hashStr } from '@/core/utils/math-util.utils';

/** An oriented rectangle in the item's local frame: centre, half sizes, cos/sin of its turn. */
export type Box = { x: number; z: number; hx: number; hz: number; c: number; s: number };
/** Spot it likes: centre and clearance radius (it stops this far from the centre). */
export type Spot = { x: number; z: number; r: number };
export type Place = {
  boxes: Box[]; // walls, solid furniture, water: it walks around them
  rooms: Box[]; // when `indoor` it must stay inside one of these; otherwise outside all of them
  indoor: boolean;
  pen?: Box; // a run or paddock it lives in: it stays inside
  spots: Spot[]; // things it likes to be near
  shelters: Spot[]; // where it sleeps
  flock?: { x: number; z: number }; // centre of the homes of its flock mates: it drifts that way
};

const inBox = (b: Box, x: number, z: number, m: number) => {
  const dx = x - b.x;
  const dz = z - b.z;
  return Math.abs(dx * b.c + dz * b.s) <= b.hx + m && Math.abs(-dx * b.s + dz * b.c) <= b.hz + m;
};

/** Can it stand here? Inside the wander circle, its pen, its room, and clear of every box by its own radius `m`. */
export function standable(p: Place, radius: number, m: number, x: number, z: number): boolean {
  if (p.pen) {
    if (!inBox(p.pen, x, z, -m)) return false;
  } else if (x * x + z * z > radius * radius) return false;
  for (const b of p.boxes) if (inBox(b, x, z, m)) return false;
  if (p.indoor) {
    let ok = false;
    for (const b of p.rooms) if (inBox(b, x, z, -m * 0.5)) ok = true;
    if (!ok) return false;
  } else for (const b of p.rooms) if (inBox(b, x, z, m * 0.5)) return false;
  return true;
}

const STEP_CHECK = 0.12;
/** Is the straight line from (ax, az) to (bx, bz) walkable? */
function pathClear(
  p: Place,
  radius: number,
  m: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP_CHECK));
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    if (!standable(p, radius, m, ax + (bx - ax) * k, az + (bz - az) * k)) return false;
  }
  return true;
}

// ---------- state machine ----------

type Mood = 'idle' | 'walk' | 'forage' | 'rest' | 'sleep';
export type CritterState = {
  x: number;
  z: number; // offset from home, item-local metres
  h: number; // heading, rad about y (0 = facing the item's front)
  mood: Mood;
  left: number; // seconds left in this mood
  tx: number;
  tz: number;
  goSleep: boolean;
  restPose: Pose;
  sit: number;
  lie: number; // displayed pose weights 0..1
  walk: number; // 0..1 how much it is walking (legs, bob)
  phase: number; // gait phase, rad
  rng: number;
  seed: number; // per-animal constant for idle timing
};

export function initState(id: string): CritterState {
  const seed = hashStr(id);
  return {
    x: 0,
    z: 0,
    h: 0,
    mood: 'idle',
    left: 1 + (seed % 300) / 100,
    tx: 0,
    tz: 0,
    goSleep: false,
    restPose: 'sit',
    sit: 0,
    lie: 0,
    walk: 0,
    phase: 0,
    rng: seed ^ 0x5bd1e995,
    seed: seed & 0xffff,
  };
}

/** Next random number in [0, 1) from the animal's own stream (mulberry32). Mutates the state: the sequence depends only on the id and how many were drawn. */
export function rnd(s: CritterState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const between = (s: CritterState, [a, b]: [number, number]) => a + rnd(s) * (b - a);
const wrapPi = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const damp = (cur: number, want: number, rate: number, dt: number) =>
  cur + (want - cur) * (1 - Math.exp(-rate * dt));

export type Cfg = { b: Behaviour; spec: CritterSpec; radius: number; speed: number; pose: Pose };

/** Choose somewhere to walk: a spot it likes (40%), its flock, or a random place in range. Needs a clear line. Returns false when nothing fits. */
function pickTarget(s: CritterState, c: Cfg, p: Place, toShelter: boolean): boolean {
  const list = toShelter ? p.shelters : p.spots;
  for (let i = 0; i < 8; i++) {
    let tx: number;
    let tz: number;
    if (list.length && (toShelter || rnd(s) < 0.4)) {
      const sp = list[Math.floor(rnd(s) * list.length)];
      const a = Math.atan2(s.x - sp.x, s.z - sp.z) + (rnd(s) - 0.5) * 1.6; // stop on the side it comes from
      const d = sp.r + c.spec.r + 0.15;
      tx = sp.x + Math.sin(a) * d;
      tz = sp.z + Math.cos(a) * d;
    } else {
      const r = c.radius * Math.sqrt(rnd(s));
      const a = rnd(s) * Math.PI * 2;
      tx = Math.sin(a) * r;
      tz = Math.cos(a) * r;
      if (p.pen) {
        tx = p.pen.x + (rnd(s) * 2 - 1) * p.pen.hx;
        tz = p.pen.z + (rnd(s) * 2 - 1) * p.pen.hz;
      }
      if (c.b.flock && p.flock && rnd(s) < 0.6) {
        tx = (tx + p.flock.x * 1.5) / 2.5;
        tz = (tz + p.flock.z * 1.5) / 2.5;
      }
    }
    if (Math.hypot(tx - s.x, tz - s.z) < 0.25) continue;
    if (
      !standable(p, c.radius, c.spec.r, tx, tz) ||
      !pathClear(p, c.radius, c.spec.r, s.x, s.z, tx, tz)
    )
      continue;
    s.tx = tx;
    s.tz = tz;
    s.mood = 'walk';
    s.goSleep = toShelter;
    return true;
  }
  return false;
}

/** After idling: walk, forage, settle down or stand around. */
function nextMood(s: CritterState, c: Cfg, p: Place | null) {
  if (p && rnd(s) < 0.5 && pickTarget(s, c, p, false)) return;
  const r = rnd(s);
  if (r < c.b.forageP) {
    s.mood = 'forage';
    s.left = between(s, [2.5, 6]);
    return;
  }
  if (p && r < c.b.forageP + 0.25) {
    s.mood = 'rest';
    s.restPose = c.b.rest[Math.floor(rnd(s) * c.b.rest.length)];
    s.left = between(s, [6, 18]);
    return;
  }
  s.mood = 'idle';
  s.left = between(s, c.b.pause);
}

/**
 * Advance one animal by dt seconds. `p` null = it cannot move (not roaming): it only idles and forages in place and holds its chosen pose.
 * `night` makes a roaming animal walk to its shelter and sleep. Mutates `s`.
 */
export function stepCritter(
  s: CritterState,
  c: Cfg,
  p: Place | null,
  night: boolean,
  dt: number,
): void {
  s.left -= dt;
  const roams = p !== null && c.radius > 0;
  if (roams && c.b.sleeps) {
    if (night && s.mood !== 'sleep' && !(s.mood === 'walk' && s.goSleep)) {
      if (!(p.shelters.length && pickTarget(s, c, p, true))) {
        s.mood = 'sleep';
        s.walk = 0;
      }
    } else if (!night && s.mood === 'sleep') {
      s.mood = 'idle';
      s.left = 1 + rnd(s) * 2;
    }
  }
  if (s.mood === 'walk') {
    if (!roams) s.mood = 'idle';
    else walk(s, c, p, dt);
  } else if (s.mood !== 'sleep' && s.left <= 0) {
    if (s.mood === 'forage' || s.mood === 'rest') {
      s.mood = 'idle';
      s.left = between(s, c.b.pause);
    } else nextMood(s, c, roams ? p : null);
  }
  s.walk = damp(s.walk, s.mood === 'walk' ? 1 : 0, 6, dt);
  if (s.walk < 0.002) s.walk = 0;
  const lieWant =
    s.mood === 'sleep' ||
    (s.mood === 'rest' && s.restPose === 'lie') ||
    (!roams && c.pose === 'lie')
      ? 1
      : 0;
  const sitWant =
    (s.mood === 'rest' && s.restPose === 'sit') || (!roams && c.pose === 'sit') ? 1 : 0;
  s.sit = damp(s.sit, sitWant, 3.5, dt);
  s.lie = damp(s.lie, lieWant, 3.5, dt);
}

function walk(s: CritterState, c: Cfg, p: Place, dt: number) {
  const dx = s.tx - s.x;
  const dz = s.tz - s.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.08) {
    arrive(s, c);
    return;
  }
  const want = Math.atan2(dx, dz);
  const diff = wrapPi(want - s.h);
  s.h += Math.sign(diff) * Math.min(Math.abs(diff), c.b.turn * dt);
  if (Math.abs(diff) > 0.6) return; // turn on the spot before setting off
  const step = Math.min(
    dist,
    c.b.walk *
      c.speed *
      dt *
      (c.spec.kind === 'hop' ? 0.6 + 0.8 * Math.abs(Math.sin(s.phase / 2)) : 1),
  );
  const nx = s.x + Math.sin(s.h) * step;
  const nz = s.z + Math.cos(s.h) * step;
  if (!standable(p, c.radius, c.spec.r, nx, nz) && standable(p, c.radius, c.spec.r, s.x, s.z)) {
    s.mood = 'idle'; // something moved into its way: stop and think again
    s.left = 0.5 + rnd(s);
    return;
  }
  s.x = nx;
  s.z = nz;
  s.phase = (s.phase + (step / c.b.stride) * Math.PI * 2) % (Math.PI * 4);
}

function arrive(s: CritterState, c: Cfg) {
  if (s.goSleep) {
    s.mood = 'sleep';
    return;
  }
  s.goSleep = false;
  if (rnd(s) < 0.5 && c.b.rest.length) {
    s.mood = 'rest';
    s.restPose = c.b.rest[Math.floor(rnd(s) * c.b.rest.length)];
    s.left = between(s, [6, 16]);
  } else {
    s.mood = 'idle';
    s.left = between(s, c.b.pause);
  }
}
