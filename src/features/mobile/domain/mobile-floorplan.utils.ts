// The maths of the Floor plan card (docs/mobile.md): which part of the plan is drawn, how it pans and zooms, and the shapes and colours it is drawn with.
// Pure: no React, no DOM. The viewport is VIEW_W x VIEW_H units; a View maps plan metres to those units (unit = metre * k + x or y).
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { levelIdOf, onLevel, sortedLevels } from '@/features/plans/domain/levels.utils';
import type {
  Item,
  Level,
  Opening,
  Plan,
  Pt,
  Room,
  Wall,
} from '@/features/plans/domain/plan.model';

export const VIEW_W = 400;
export const VIEW_H = 300;
/** Empty space kept round the plan when it fits the viewport. */
export const FIT_PAD = 16;
/** How far in a person can zoom, as a multiple of the fitting zoom. */
export const ZOOM_MAX = 8;
/** Walls lower than this (m) are garden fences and hedges: drawn thin, and they do not decide what the plan fits to. */
const LOW_WALL = 1.2;
const MAX_ITEM_SHAPES = 600;
const MAX_DOTS = 300;
/** A device on the edge of its room (a camera on the outside of the wall) still belongs to it. */
const ROOM_MARGIN = 0.3;
const WARM_WHITE: [number, number, number] = [255, 214, 160];

export type View = { x: number; y: number; k: number };
export type Box = { x: number; y: number; w: number; h: number };
export type Seg = [Pt, Pt];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (n: number) => Math.round(n * 100) / 100;

// ---- which part of the plan -------------------------------------------------------------------------------------------------

export type Floor = {
  walls: Wall[];
  fences: Wall[];
  openings: Opening[];
  rooms: Room[];
  items: Item[];
};

/** Only what is on one level, with the low garden walls told apart from the walls of the house. */
export function floorOf(plan: Plan, levelId: string): Floor {
  const c = onLevel(plan, levelId);
  const low = (w: Wall) => w.height !== undefined && w.height < LOW_WALL;
  return { ...c, walls: c.walls.filter((w) => !low(w)), fences: c.walls.filter(low) };
}

/** The levels that have rooms, bottom to top: the ones worth a button. A plan with none still has its first level. */
export function floorLevels(plan: Plan): Level[] {
  const have = sortedLevels(plan).filter((l) =>
    plan.rooms.some((r) => levelIdOf(plan, r) === l.id),
  );
  return have.length ? have : sortedLevels(plan).slice(0, 1);
}

/** The level shown first: the lowest one that has rooms. */
export const defaultLevel = (plan: Plan): string => floorLevels(plan)[0].id;

/** The box round the rooms and walls of a floor (at least a metre each way), or null when it has none. */
export function floorBounds(f: Floor): Box | null {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  const add = (x: number, y: number) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const r of f.rooms) (add(r.x, r.y), add(r.x + r.w, r.y + r.h));
  for (const w of f.walls) (add(w.a.x, w.a.y), add(w.b.x, w.b.y));
  if (!Number.isFinite(x0)) return null;
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}

/** The smallest room (an alcove beats its host) under a plan point, `margin` metres of slack allowed. */
export function hitRoom(
  rooms: readonly Room[],
  x: number,
  y: number,
  margin = 0,
): Room | undefined {
  let best: Room | undefined;
  for (const r of rooms) {
    if (x < r.x - margin || x > r.x + r.w + margin || y < r.y - margin || y > r.y + r.h + margin)
      continue;
    if (!best || r.w * r.h < best.w * best.h) best = r;
  }
  return best;
}

// ---- pan and zoom -------------------------------------------------------------------------------------------------------------

/** The view that shows all of `box`, centred, with `pad` units to spare. */
export function fitView(box: Box, pad = FIT_PAD): View {
  const k = Math.min((VIEW_W - 2 * pad) / box.w, (VIEW_H - 2 * pad) / box.h);
  return { k, x: VIEW_W / 2 - (box.x + box.w / 2) * k, y: VIEW_H / 2 - (box.y + box.h / 2) * k };
}

/** Zoom by `factor` keeping the viewport point (px, py) still; the zoom stays within kMin..kMax. */
export function zoomAt(
  view: View,
  factor: number,
  px: number,
  py: number,
  kMin = 0,
  kMax = Infinity,
): View {
  if (!(factor > 0) || !Number.isFinite(factor) || view.k <= 0) return view;
  const k = clamp(view.k * factor, kMin, kMax);
  const f = k / view.k;
  return { k, x: px - (px - view.x) * f, y: py - (py - view.y) * f };
}

/** Two fingers moved from `prev` to `next`: zoom by how much they spread, about where they were, and follow their middle. */
export function pinch(view: View, prev: [Pt, Pt], next: [Pt, Pt], kMin = 0, kMax = Infinity): View {
  const d0 = Math.hypot(prev[0].x - prev[1].x, prev[0].y - prev[1].y);
  const d1 = Math.hypot(next[0].x - next[1].x, next[0].y - next[1].y);
  const m0 = { x: (prev[0].x + prev[1].x) / 2, y: (prev[0].y + prev[1].y) / 2 };
  const m1 = { x: (next[0].x + next[1].x) / 2, y: (next[0].y + next[1].y) / 2 };
  const z = zoomAt(view, d0 < 1 ? 1 : d1 / d0, m0.x, m0.y, kMin, kMax);
  return { ...z, x: z.x + m1.x - m0.x, y: z.y + m1.y - m0.y };
}

export const panBy = (v: View, dx: number, dy: number): View => ({
  ...v,
  x: v.x + dx,
  y: v.y + dy,
});

/** Keeps the plan from being lost: zoom within fit..fit*ZOOM_MAX; a plan smaller than the viewport sits centred, a bigger one cannot be dragged past its edges. */
export function clampView(view: View, box: Box, fitK: number, pad = FIT_PAD): View {
  const k = clamp(view.k, fitK, fitK * ZOOM_MAX);
  const axis = (pos: number, lo: number, size: number, span: number) =>
    size * k + 2 * pad <= span + 1e-6
      ? span / 2 - (lo + size / 2) * k
      : clamp(pos, span - pad - (lo + size) * k, pad - lo * k);
  return { k, x: axis(view.x, box.x, box.w, VIEW_W), y: axis(view.y, box.y, box.h, VIEW_H) };
}

/** Zoomed in enough that dragging pans the plan instead of scrolling the page. */
export const isZoomed = (view: View, fitK: number): boolean => view.k > fitK * 1.05;

export const lerpView = (a: View, b: View, t: number): View => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  k: a.k + (b.k - a.k) * t,
});

// ---- colours --------------------------------------------------------------------------------------------------------------------

/** The colour a light really shines ("r g b", for `rgb(var(--x) / .5)`): its rgb_color, else warm white. */
export function lightColor(st: HAState | undefined): string {
  const c = st?.attributes.rgb_color;
  const ok = Array.isArray(c) && c.length === 3 && c.every((n) => Number.isFinite(n));
  return (ok ? c : WARM_WHITE).map((n) => clamp(Math.round(n), 0, 255)).join(' ');
}

export type Glow = { rgb: string; level: number };

/** What a room glows with: the mean colour of its lights that are on and how bright they are (0.35..1); null when none is on. */
export function roomGlow(
  lights: readonly string[],
  states: Readonly<Record<string, HAState>>,
): Glow | null {
  const on = lights.flatMap((id) => (states[id]?.state === 'on' ? [states[id]] : []));
  if (!on.length) return null;
  const sum = [0, 0, 0];
  let bright = 0;
  for (const st of on) {
    lightColor(st)
      .split(' ')
      .forEach((n, i) => (sum[i] += Number(n)));
    const b = st.attributes.brightness;
    bright += typeof b === 'number' && Number.isFinite(b) ? clamp(b / 255, 0, 1) : 1;
  }
  return {
    rgb: sum.map((n) => Math.round(n / on.length)).join(' '),
    level: clamp(bright / on.length, 0.35, 1),
  };
}

// ---- shapes ---------------------------------------------------------------------------------------------------------------------

export type Gap = { a: Pt; b: Pt; type: Opening['type'] };

/** The solid pieces of the walls with a gap where each door or window is, and the gaps themselves. */
export function wallLines(
  walls: readonly Wall[],
  openings: readonly Opening[],
): { pieces: Seg[]; gaps: Gap[] } {
  const byWall = new Map<string, Opening[]>();
  for (const o of openings) byWall.set(o.wallId, [...(byWall.get(o.wallId) ?? []), o]);
  const pieces: Seg[] = [];
  const gaps: Gap[] = [];
  for (const w of walls) {
    const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    if (len < 1e-6) continue;
    const at = (t: number): Pt => ({
      x: w.a.x + (w.b.x - w.a.x) * t,
      y: w.a.y + (w.b.y - w.a.y) * t,
    });
    const spans = (byWall.get(w.id) ?? [])
      .map((o) => ({
        s: clamp(o.t - o.width / 2 / len, 0, 1),
        e: clamp(o.t + o.width / 2 / len, 0, 1),
        type: o.type,
      }))
      .filter((p) => p.e > p.s)
      .sort((p, q) => p.s - q.s);
    let cursor = 0;
    for (const p of spans) {
      if (p.s > cursor) pieces.push([at(cursor), at(p.s)]);
      cursor = Math.max(cursor, p.e);
      gaps.push({ a: at(p.s), b: at(p.e), type: p.type });
    }
    if (cursor < 1) pieces.push([at(cursor), at(1)]);
  }
  return { pieces, gaps };
}

/** SVG path data for a list of line segments. */
export const segsPath = (segs: readonly Seg[]): string =>
  segs.map(([a, b]) => `M${round(a.x)} ${round(a.y)}L${round(b.x)} ${round(b.y)}`).join('');

/** Outlines of the furniture that stands in a room (its width, depth and turn), as one path. */
export function itemsPath(items: readonly Item[], rooms: readonly Room[]): string {
  const out: string[] = [];
  for (const i of items) {
    if (out.length >= MAX_ITEM_SHAPES) break;
    if (i.mount || !(i.w > 0 && i.d > 0) || !hitRoom(rooms, i.x, i.y, ROOM_MARGIN)) continue; // rack equipment is drawn inside its rack's outline
    const a = (i.rot * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const pts = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) => {
      const [dx, dy] = [(u * i.w) / 2, (v * i.d) / 2];
      return `${round(i.x + dx * c - dy * s)} ${round(i.y + dx * s + dy * c)}`;
    });
    out.push(`M${pts.join('L')}Z`);
  }
  return out.join('');
}

export type Dot = { id: string; entity: string; x: number; y: number };

/** Where the device dots go: at their furniture, or beside it on a ring when another dot is within `gap` metres (several devices on one lamp or one desk). */
export function dotsOf(items: readonly Item[], rooms: readonly Room[], gap = 0.45): Dot[] {
  const placed: Dot[] = [];
  for (const i of items) {
    if (placed.length >= MAX_DOTS) break;
    if (!i.entity || !hitRoom(rooms, i.x, i.y, ROOM_MARGIN)) continue;
    const free = (x: number, y: number) => !placed.some((p) => Math.hypot(p.x - x, p.y - y) < gap);
    let [x, y] = [i.x, i.y];
    for (let n = 0; n < 8 && !free(x, y); n++) {
      x = i.x + gap * Math.cos((n * Math.PI) / 4);
      y = i.y + gap * Math.sin((n * Math.PI) / 4);
    }
    placed.push({ id: i.id, entity: i.entity, x, y });
  }
  return placed;
}
