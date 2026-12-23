// Geometry for the sync: how big a room made from an area is, how a set of new rooms is packed side by side, where in a room a new piece goes, and which doors join
// neighbouring rooms. Everything is on a 0.1 m grid so walls line up. Pure.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import type { Item, Plan, Room } from '@/features/plans/domain/plan.model';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { spotOf, type Spot } from './twin-kinds.utils';

const GRID = 0.1;
const snap = (v: number): number => Math.round(v / GRID) * GRID;
const r1 = (v: number): number => Math.round(v * 10) / 10;

export const MIN_ROOM_SIDE = 1.8;
const MIN_AREA = 8;
const MAX_AREA = 40;
const PER_DEVICE = 1.5;
const BLOCK_ASPECT = 1.4;
/** Space left between the existing rooms and a block of new ones. */
export const BLOCK_GAP = 1.5;

/** Floor area in m2 for a room made from an area with this many devices: 8 m2 empty, 1.5 m2 more per device, 40 m2 at most. */
export const areaFor = (devices: number): number =>
  Math.min(MAX_AREA, Math.max(MIN_AREA, MIN_AREA + PER_DEVICE * devices));

export type RoomWant = { key: string; area: number };
export type Rect = { key: string; x: number; y: number; w: number; h: number };

/**
 * Packs rooms into one block by splitting a rectangle in two again and again (the largest rooms first, the areas of both halves as even as can be), so neighbours share
 * whole edges and no gap is left. Positions are relative to the block's top left corner. Deterministic for the same input.
 */
export function packRooms(wants: readonly RoomWant[]): { rects: Rect[]; w: number; h: number } {
  if (!wants.length) return { rects: [], w: 0, h: 0 };
  const sorted = [...wants].sort((a, b) => b.area - a.area || a.key.localeCompare(b.key));
  const total = sorted.reduce((n, r) => n + r.area, 0);
  const W = Math.max(MIN_ROOM_SIDE, snap(Math.sqrt(total * BLOCK_ASPECT)));
  const H = Math.max(MIN_ROOM_SIDE, snap(total / W));
  const rects: Rect[] = [];
  const split = (list: readonly RoomWant[], x: number, y: number, w: number, h: number): void => {
    if (list.length === 1) {
      rects.push({ key: list[0].key, x: r1(x), y: r1(y), w: r1(w), h: r1(h) });
      return;
    }
    const sum = list.reduce((n, r) => n + r.area, 0);
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < list.length - 1; i++) {
      acc += list[i].area;
      cut = i + 1;
      if (acc >= sum / 2) break;
    }
    const first = list.slice(0, cut);
    const share = first.reduce((n, r) => n + r.area, 0) / sum;
    if (w >= h) {
      const w1 = Math.min(w - MIN_ROOM_SIDE, Math.max(MIN_ROOM_SIDE, snap(w * share)));
      split(first, x, y, w1, h);
      split(list.slice(cut), x + w1, y, w - w1, h);
    } else {
      const h1 = Math.min(h - MIN_ROOM_SIDE, Math.max(MIN_ROOM_SIDE, snap(h * share)));
      split(first, x, y, w, h1);
      split(list.slice(cut), x, y + h1, w, h - h1);
    }
  };
  split(sorted, 0, 0, W, H);
  return { rects, w: W, h: H };
}

/** Where the next block of rooms starts on a level: to the right of what is there (BLOCK_GAP away), top aligned; the origin when the level is empty. */
export function blockOrigin(plan: Plan, levelId: string): { x: number; y: number } {
  const rooms = plan.rooms.filter((r) => levelIdOf(plan, r) === levelId);
  if (!rooms.length) return { x: 0, y: 0 };
  return {
    x: r1(Math.max(...rooms.map((r) => r.x + r.w)) + BLOCK_GAP),
    y: r1(Math.min(...rooms.map((r) => r.y))),
  };
}

// ---- doors between neighbours ------------------------------------------------------------------------------------------------------------------------------

export type Shared = {
  a: string;
  b: string;
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
};
const EPS = 0.06;
const MIN_DOOR_EDGE = 1.2;

/** Edges two packed rooms share, each at least a doorway long. `axis` x means the shared edge runs along x (rooms stacked), `at` is its y. */
export function sharedEdges(rects: readonly Rect[]): Shared[] {
  const out: Shared[] = [];
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) {
      const p = rects[i];
      const q = rects[j];
      const overlapX = [Math.max(p.x, q.x), Math.min(p.x + p.w, q.x + q.w)] as const;
      const overlapY = [Math.max(p.y, q.y), Math.min(p.y + p.h, q.y + q.h)] as const;
      if (Math.abs(p.y + p.h - q.y) < EPS || Math.abs(q.y + q.h - p.y) < EPS) {
        if (overlapX[1] - overlapX[0] >= MIN_DOOR_EDGE)
          out.push({
            a: p.key,
            b: q.key,
            axis: 'x',
            at: Math.abs(p.y + p.h - q.y) < EPS ? q.y : p.y,
            from: overlapX[0],
            to: overlapX[1],
          });
      } else if (Math.abs(p.x + p.w - q.x) < EPS || Math.abs(q.x + q.w - p.x) < EPS) {
        if (overlapY[1] - overlapY[0] >= MIN_DOOR_EDGE)
          out.push({
            a: p.key,
            b: q.key,
            axis: 'y',
            at: Math.abs(p.x + p.w - q.x) < EPS ? q.x : p.x,
            from: overlapY[0],
            to: overlapY[1],
          });
      }
    }
  return out;
}

/** The fewest doors that join every reachable room: a spanning tree over the shared edges, longest edges first so the doors open onto the widest openings. */
export function doorEdges(edges: readonly Shared[]): Shared[] {
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    const p = parent.get(k) ?? k;
    if (p === k) return k;
    const root = find(p);
    parent.set(k, root);
    return root;
  };
  const picked: Shared[] = [];
  for (const e of [...edges].sort(
    (x, y) => y.to - y.from - (x.to - x.from) || x.a.localeCompare(y.a) || x.b.localeCompare(y.b),
  )) {
    const ra = find(e.a);
    const rb = find(e.b);
    if (ra === rb) continue;
    parent.set(ra, rb);
    picked.push(e);
  }
  return picked;
}

// ---- where a new piece goes in a room ------------------------------------------------------------------------------------------------------------------

export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Spotted = { x: number; y: number; rot: number };

const WALL_INSET = 0.02;
const FLOOR_INSET = 0.35;
const STEP = 0.3;
const MARGIN = 0.08;

const boxOf = (x: number, y: number, w: number, d: number, rot: number): Box => {
  const turned = Math.round(rot / 90) % 2 !== 0;
  const [bw, bd] = turned ? [d, w] : [w, d];
  return { x0: x - bw / 2, y0: y - bd / 2, x1: x + bw / 2, y1: y + bd / 2 };
};
const clash = (a: Box, b: Box): boolean =>
  a.x0 < b.x1 + MARGIN && a.x1 > b.x0 - MARGIN && a.y0 < b.y1 + MARGIN && a.y1 > b.y0 - MARGIN;

/** Boxes of the pieces already standing in the room that compete for the same kind of spot. */
export function takenBoxes(plan: Plan, room: Room, spot: Spot): Box[] {
  const level = levelIdOf(plan, room);
  return plan.items
    .filter(
      (i) =>
        !i.mount &&
        levelIdOf(plan, i) === level &&
        i.x >= room.x &&
        i.x <= room.x + room.w &&
        i.y >= room.y &&
        i.y <= room.y + room.h &&
        spotOf(i.kind) === spot,
    )
    .map((i: Item) => boxOf(i.x, i.y, i.w, i.d, i.rot));
}

/**
 * The first free spot for a catalog kind in a room: hanging pieces fan out from the middle, wall pieces go along the walls (north, east, south, west) with their back to the
 * wall, floor pieces stand a little off the walls. When nothing is free the middle of the room. `taken` are the boxes of the same kind of spot already there.
 */
export function spotInRoom(room: Room, kind: string, taken: readonly Box[]): Spotted {
  const def = CATALOG[kind];
  const w = def?.w ?? 0.2;
  const d = def?.d ?? 0.2;
  const spot = spotOf(kind);
  const free = (x: number, y: number, rot: number): boolean => {
    const b = boxOf(x, y, w, d, rot);
    return (
      b.x0 >= room.x &&
      b.x1 <= room.x + room.w &&
      b.y0 >= room.y &&
      b.y1 <= room.y + room.h &&
      !taken.some((t) => clash(b, t))
    );
  };
  const cx = room.x + room.w / 2;
  const cy = room.y + room.h / 2;
  if (spot === 'ceiling') {
    const step = Math.max(0.7, w + 0.3);
    const cells: Spotted[] = [];
    for (let gx = -4; gx <= 4; gx++)
      for (let gy = -4; gy <= 4; gy++)
        cells.push({ x: r1(cx + gx * step), y: r1(cy + gy * step), rot: 0 });
    cells.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
    return cells.find((c) => free(c.x, c.y, c.rot)) ?? { x: r1(cx), y: r1(cy), rot: 0 };
  }
  const inset = spot === 'wall' ? WALL_INSET : FLOOR_INSET;
  const sides: Spotted[][] = [[], [], [], []];
  const first = 0.4 + Math.max(w, d) / 2;
  for (let t = first; t <= room.w - first; t += STEP) {
    sides[0].push({ x: r1(room.x + t), y: r1(room.y + inset + d / 2), rot: 0 });
    sides[2].push({
      x: r1(room.x + t),
      y: r1(room.y + room.h - inset - d / 2),
      rot: spot === 'wall' ? 180 : 0,
    });
  }
  for (let t = first; t <= room.h - first; t += STEP) {
    sides[1].push({
      x: r1(room.x + room.w - inset - d / 2),
      y: r1(room.y + t),
      rot: spot === 'wall' ? 90 : 0,
    });
    sides[3].push({
      x: r1(room.x + inset + d / 2),
      y: r1(room.y + t),
      rot: spot === 'wall' ? 270 : 0,
    });
  }
  return sides.flat().find((c) => free(c.x, c.y, c.rot)) ?? { x: r1(cx), y: r1(cy), rot: 0 };
}
