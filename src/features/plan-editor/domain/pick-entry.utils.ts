import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import { hasTilt, tiltBounds } from '@/features/plans/domain/item-tilt.utils';
import { itemExtent } from './edit-math.utils';

/**
 * The pick entry of a furniture item: a handful of boxes built from its biggest parts, in the item's own frame, and what ranking needs to know about it
 * (src/features/plan-editor/domain/pick-rank.utils.ts ranks the entries under the pointer ray).
 */

type V3t = [number, number, number];
export type V3 = { x: number; y: number; z: number };
export type Ray = { o: V3; d: V3 };
/** A box in the item's own frame (x along its width, z along its depth, y = height above the surface it stands on): centre and half sizes. */
export type LBox = { c: V3t; h: V3t };

export const MAX_PICK_BOXES = 12;
/** Parts whose longest side is below this (m) are specks, left out of the pick boxes. */
const MIN_PART = 0.04;
/** A part is a silhouette part when it is at least this share of the item's volume, or at least this share of its longest side (poles, rails, legs). Small contents (books, bins, knobs) are left out, so a shelf's cells stay open. */
const SILHOUETTE_VOLUME = 0.015;
const SILHOUETTE_LENGTH = 0.35;
/** Glass thinner than this (m) in its thinnest side is not a target (a pane, a railing). */
const MIN_GLASS = 0.05;
/** An item no taller than this (m) and with a footprint of at least `FLAT_AREA` (m2) lies on the floor like a rug and loses to whatever stands on it. A small puck is not a rug. */
const FLAT_H = 0.06;
const FLAT_AREA = 0.1;
/** A box is never thinner than this (m): a rug stays hittable. */
const MIN_THICK = 0.04;

// ---- boxes from parts ------------------------------------------------------------------------------------------------------

/** Half sizes of the axis-aligned box that holds a box of half sizes `h` turned by the Euler angles `r` (three's default XYZ order). */
function turnedHalf(h: V3t, r: V3t): V3t {
  const [x, y, z] = r;
  const a = Math.cos(x),
    b = Math.sin(x),
    c = Math.cos(y),
    d = Math.sin(y),
    e = Math.cos(z),
    f = Math.sin(z);
  const ae = a * e,
    af = a * f,
    be = b * e,
    bf = b * f;
  const m = [c * e, -c * f, d, af + be * d, ae - bf * d, -b * c, bf - ae * d, be + af * d, a * c]; // rows of the rotation matrix
  return [0, 1, 2].map(
    (i) =>
      Math.abs(m[i * 3]) * h[0] + Math.abs(m[i * 3 + 1]) * h[1] + Math.abs(m[i * 3 + 2]) * h[2],
  ) as V3t;
}

const volume = (b: LBox) => 8 * b.h[0] * b.h[1] * b.h[2];

const unionOf = (a: LBox, b: LBox): LBox => {
  const c: V3t = [0, 0, 0];
  const h: V3t = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const lo = Math.min(a.c[i] - a.h[i], b.c[i] - b.h[i]);
    const hi = Math.max(a.c[i] + a.h[i], b.c[i] + b.h[i]);
    c[i] = (lo + hi) / 2;
    h[i] = (hi - lo) / 2;
  }
  return { c, h };
};

const inside = (a: LBox, b: LBox) =>
  [0, 1, 2].every((i) => Math.abs(a.c[i] - b.c[i]) + a.h[i] <= b.h[i] + 1e-6);

/** The box one part fills, in the def's own coordinates, or null when it is not a pick target (detail, glow, thin glass, a speck). */
export function partBox(p: Part): LBox | null {
  if (p.detail || p.glow) return null;
  const half: V3t = [p.s[0] / 2, p.s[1] / 2, p.s[2] / 2];
  const h = p.r ? turnedHalf(half, p.r) : half;
  if (p.glass && Math.min(...half) * 2 < MIN_GLASS) return null;
  if (Math.max(...h) * 2 < MIN_PART) return null;
  return { c: [p.p[0], p.p[1], p.p[2]], h };
}

/** The parts that make the silhouette (see `SILHOUETTE_VOLUME`); all of them when none would be left out or none would stay. */
function silhouetteBoxes(boxes: LBox[]): LBox[] {
  if (boxes.length < 2) return boxes;
  const all = boxes.reduce((u, b) => unionOf(u, b));
  const vol = volume(all);
  const long = Math.max(...all.h) * 2;
  const keep = boxes.filter(
    (b) => volume(b) >= vol * SILHOUETTE_VOLUME || Math.max(...b.h) * 2 >= long * SILHOUETTE_LENGTH,
  );
  return keep.length ? keep : boxes;
}

/** Merge boxes (cheapest union first: the least empty space added) until at most `max` remain. */
export function mergeBoxes(boxes: LBox[], max = MAX_PICK_BOXES): LBox[] {
  const out = boxes.filter(
    (b, i) => !boxes.some((o, j) => j !== i && inside(b, o) && (!inside(o, b) || j < i)),
  ); // a box inside another adds nothing
  while (out.length > max) {
    let best = Infinity;
    let bi = 0;
    let bj = 1;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const waste = volume(unionOf(out[i], out[j])) - volume(out[i]) - volume(out[j]);
        if (waste < best) [best, bi, bj] = [waste, i, j];
      }
    }
    out[bi] = unionOf(out[bi], out[bj]);
    out.splice(bj, 1);
  }
  return out;
}

const defBoxes = new WeakMap<Def, LBox[] | null>();

/** The merged pick boxes of a def (def coordinates, standing on y = 0), or null when it has none to offer (models, cars and glass-only pieces use the whole box). */
export function boxesOfDef(def: Def): LBox[] | null {
  const cached = defBoxes.get(def);
  if (cached !== undefined) return cached;
  const parts = def.model || def.car ? [] : def.parts.map(partBox).filter((b): b is LBox => !!b);
  const out = parts.length ? mergeBoxes(silhouetteBoxes(parts)) : null;
  defBoxes.set(def, out);
  return out;
}

// ---- entries ---------------------------------------------------------------------------------------------------------------

/** What the picker knows about one item: where it stands, its boxes and what ranking needs. */
export type PickEntry = {
  id: string;
  /** Plan x, z of the centre; `y` = height of the surface the item stands on (world). */
  x: number;
  z: number;
  y: number;
  /** cos and sin of the item's turn about the vertical axis (three: rotation.y = -rot). */
  cos: number;
  sin: number;
  boxes: LBox[];
  /** The whole bounding box (footprint w x d, drawn height): padded for tiny things, outlined on hover. */
  whole: LBox;
  /** A ceiling fixture: picked by a floor dot instead. */
  dot: boolean;
  flat: boolean;
  locked: boolean;
  /** Volume of the whole box, base and top (m above `y`), and the plan order: tie-breaks and "rests on" tests. */
  vol: number;
  base: number;
  top: number;
  order: number;
};

export type ItemLike = {
  id: string;
  x: number;
  y: number;
  rot: number;
  w: number;
  d: number;
  h: number;
  rx?: number;
  rz?: number;
  elev?: number;
  locked?: boolean;
};

/**
 * Build the entry of an item standing on a surface at height `lv`. `cutH`: the wall cut-away height for solid pieces (their drawn top is clipped to it). A tilted piece is picked by
 * the one box that holds it as drawn (`tiltBounds`, in its yaw frame): its parts' boxes are for the upright pose.
 */
export function buildEntry(
  def: Def,
  it: ItemLike,
  lv: number,
  order: number,
  opts: { ceiling?: boolean; cutH?: number } = {},
): PickEntry {
  const tb = hasTilt(it) ? tiltBounds(it) : null;
  const e = it.elev ?? 0;
  const { y0, y1 } = tb ? { y0: e + tb.y0, y1: e + tb.y1 } : itemExtent(def, it, opts.cutH);
  const whole: LBox = tb
    ? {
        c: [(tb.x0 + tb.x1) / 2, (y0 + y1) / 2, (tb.z0 + tb.z1) / 2],
        h: [(tb.x1 - tb.x0) / 2, Math.max(0.005, (y1 - y0) / 2), (tb.z1 - tb.z0) / 2],
      }
    : {
        c: [0, (y0 + y1) / 2, 0],
        h: [it.w / 2, Math.max(0.005, (y1 - y0) / 2), it.d / 2],
      };
  const rad = (-it.rot * Math.PI) / 180;
  const kx = it.w / def.w;
  const ky = it.h / def.h;
  const kz = it.d / def.d;
  const top = y1;
  const boxes = (tb ? [] : (boxesOfDef(def) ?? [])).map((b): LBox => {
    // the same transform the item is drawn with, then clipped to the extent the whole box has (so floor-level and cut-away rules agree)
    const lo = Math.max(e, e + (b.c[1] - b.h[1]) * ky);
    const hi = Math.max(
      lo + MIN_THICK,
      Math.min(e + (b.c[1] + b.h[1]) * ky, Math.max(top, lo + MIN_THICK)),
    );
    return {
      c: [b.c[0] * kx, (lo + hi) / 2, b.c[2] * kz],
      h: [b.h[0] * kx, (hi - lo) / 2, b.h[2] * kz],
    };
  });
  return {
    id: it.id,
    x: it.x,
    z: it.y,
    y: lv,
    cos: Math.cos(rad),
    sin: Math.sin(rad),
    boxes: boxes.length ? boxes : [whole],
    whole,
    dot: !!opts.ceiling,
    flat: y1 - y0 <= FLAT_H && it.w * it.d >= FLAT_AREA,
    locked: !!it.locked,
    vol: volume(whole),
    base: lv + y0,
    top: lv + y1,
    order,
  };
}
