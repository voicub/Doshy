// Turning measured geometry into plan changes: new walls, doors and windows on the walls they sit in, rooms from closed loops, furniture; or snapping the walls
// already there. Returns the new plan and a diff for the preview. Pure; nothing here touches the store (the caller applies `plan` with one `editPlan`, one undo step).
import { uid } from '@/core/utils/uid.utils';
import { FLOOR_COLORS } from '@/features/plans/domain/floor-colors.utils';
import {
  OPENING_DEFAULTS,
  WALL_H,
  normalizeOpening,
  wallLen,
} from '@/features/plans/domain/geometry.utils';
import { addLevelTo } from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { firstLevelId, onLevel } from '@/features/plans/domain/levels.utils';
import type {
  Item,
  Opening,
  Plan,
  Pt,
  Room,
  Wall,
  WallStyle,
} from '@/features/plans/domain/plan.model';
import type { MObject, MOpening, MRoom, Measured } from './floor-import.model';
import { nearestOnSegment } from './import-geom.utils';
import { centroidOf, findFaces, inRing, ringToRects, type Seg } from './measured-rooms.utils';
import { snapWallsTo, type WallMove } from './snap-walls.utils';

export type ImportMode = 'replace' | 'level' | 'snap';

export type ImportOptions = {
  mode: ImportMode;
  /** The level that is replaced or snapped (the active one). */
  level: string;
  rooms: boolean;
  openings: boolean;
  objects: boolean;
  /** Snap mode: also add measured walls the plan does not have. */
  addMissing: boolean;
  /** Snap mode: how far a wall may move (m). */
  tol: number;
  style: WallStyle;
  levelName?: string;
};

export const DEFAULT_IMPORT: ImportOptions = {
  mode: 'replace',
  level: '',
  rooms: true,
  openings: true,
  objects: true,
  addMissing: false,
  tol: 0.3,
  style: 'plaster',
};

/** What the import changes, for the preview drawing and the list: walls to add, walls to take off, walls to move, and counts. */
export type ImportDiff = {
  addWalls: Seg[];
  removeWalls: Seg[];
  moves: WallMove[];
  addOpenings: number;
  removeOpenings: number;
  addRooms: number;
  /** The rooms that would be made, for drawing. */
  roomRects: { x: number; y: number; w: number; h: number }[];
  removeRooms: number;
  addItems: number;
  notes: string[];
};

export type ImportResult = { plan: Plan; diff: ImportDiff; level: string };

const OPENING_REACH = 0.3; // a door or window further than this (or 0.6 of its width: a door drawn with its swing has its middle off the wall) from every wall belongs to no wall
const GAP_REACH = 0.3; // a wall end this near the edge of a door gap counts as the gap's end
const cm = (v: number) => Math.round(v * 100) / 100;
const roundPt = (p: Pt): Pt => ({ x: cm(p.x), y: cm(p.y) });

/** Wall drawn through a door or window gap: CAD drawings stop the wall at a door; the plan keeps one wall with the opening cut in it. */
export function bridgeOpenings(m: Measured): Measured {
  const bridges: Measured['walls'] = [];
  for (const o of m.openings) {
    const reach = o.width / 2 + GAP_REACH;
    const near = m.walls
      .flatMap((w) => [w.a, w.b])
      .filter((p) => Math.hypot(p.x - o.at.x, p.y - o.at.y) <= reach);
    let best: { a: Pt; b: Pt; cost: number } | null = null;
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++) {
        const [a, b] = [near[i], near[j]];
        const span = Math.hypot(b.x - a.x, b.y - a.y);
        if (span < o.width * 0.6 || span > o.width * 1.6) continue;
        const through = nearestOnSegment(o.at, a, b);
        if (through.dist > 0.2 || through.t < 0.25 || through.t > 0.75) continue;
        const cost = through.dist + Math.abs(span - o.width);
        if (!best || cost < best.cost) best = { a, b, cost };
      }
    if (best) bridges.push({ a: best.a, b: best.b, layer: o.layer });
  }
  return bridges.length ? { ...m, walls: [...m.walls, ...bridges] } : m;
}

/** The opening on the wall it sits in (the nearest wall within reach, running the way the file says if it says), or null. */
function attach(o: MOpening, walls: readonly Wall[], level: string): Opening | null {
  let best: { w: Wall; t: number; dist: number } | null = null;
  for (const w of walls) {
    const len = wallLen(w);
    if (len < 0.2) continue;
    if (o.angle !== undefined) {
      const turn = Math.abs(Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) - o.angle) % Math.PI;
      if (Math.min(turn, Math.PI - turn) > 0.35) continue;
    }
    const n = nearestOnSegment(o.at, w.a, w.b);
    if (n.dist > Math.max(OPENING_REACH, o.width * 0.6) || (best && best.dist <= n.dist)) continue;
    best = { w, t: n.t, dist: n.dist };
  }
  if (!best) return null;
  const d = OPENING_DEFAULTS[o.type];
  return normalizeOpening(
    {
      id: uid(),
      wallId: best.w.id,
      t: best.t,
      width: cm(o.width),
      type: o.type,
      sill: o.sill ?? d.sill,
      height: o.height ?? d.height,
      level,
    },
    wallLen(best.w),
    best.w.height ?? WALL_H,
  );
}

const roundRoom = (r: Room): Room => ({ ...r, x: cm(r.x), y: cm(r.y), w: cm(r.w), h: cm(r.h) });

const roomNames = (rings: Pt[][], named: readonly MRoom[]): (string | undefined)[] =>
  rings.map((r) => {
    const c = centroidOf(r);
    return named.find((n) => n.name && inRing(c, n.poly))?.name;
  });

/** Rooms for the loops of the walls (or the outlines the file gave), as plan rooms: the first rectangle of a ring is the room, further ones are its alcoves. */
function makeRooms(
  walls: readonly Seg[],
  named: readonly MRoom[],
  level: string,
  firstNumber: number,
): { rooms: Room[]; skipped: number } {
  const given = named.length ? named.map((n) => n.poly) : null;
  const rings = given ?? findFaces(walls) ?? [];
  const names = roomNames(rings, named);
  const rooms: Room[] = [];
  let skipped = 0;
  rings.forEach((ring, i) => {
    const rects = ringToRects(ring);
    if (!rects?.length) {
      skipped++;
      return;
    }
    const base: Pick<Room, 'floor' | 'color' | 'level'> = {
      floor: 'wood',
      color: FLOOR_COLORS.wood,
      level,
    };
    const main: Room = {
      id: uid(),
      name: names[i] ?? `Room ${firstNumber + i}`,
      ...rects[0],
      ...base,
    };
    rooms.push(roundRoom(main));
    for (const r of rects.slice(1))
      rooms.push(
        roundRoom({ id: uid(), name: `${main.name} (part)`, ...r, ...base, parent: main.id }),
      );
  });
  return { rooms, skipped };
}

const itemOf = (o: MObject, level: string): Item => ({
  id: uid(),
  kind: o.kind,
  x: cm(o.at.x),
  y: cm(o.at.y),
  rot: ((Math.round(o.rot) % 360) + 360) % 360,
  w: cm(o.w),
  d: cm(o.d),
  h: cm(o.h),
  ...(o.elev && o.elev > 0.02 ? { elev: cm(o.elev) } : {}),
  level,
});

const noDiff = (): ImportDiff => ({
  addWalls: [],
  removeWalls: [],
  moves: [],
  addOpenings: 0,
  removeOpenings: 0,
  addRooms: 0,
  roomRects: [],
  removeRooms: 0,
  addItems: 0,
  notes: [],
});

/**
 * The plan after the import and what changed. `m` is already in metres, tidied and placed. replace: the level's walls (and openings, and rooms when `rooms`) are swapped for
 * the measured ones; level: a new level on top holds them; snap: existing walls move to the measured lines, nothing else is replaced.
 */
export function buildImport(plan: Plan, m: Measured, o: ImportOptions): ImportResult {
  const diff = noDiff();
  const level = o.level || firstLevelId(plan);
  if (o.mode === 'snap') return snapImport(plan, m, o, level, diff);
  let base = plan;
  let target = level;
  if (o.mode === 'level') {
    const made = addLevelTo(plan, { name: o.levelName || 'Imported floor' });
    base = made.plan;
    target = made.id;
  }
  const old =
    o.mode === 'replace'
      ? onLevel(base, target)
      : { walls: [], openings: [], rooms: [], items: [] };
  const walls: Wall[] = m.walls.map((w) => ({
    id: uid(),
    a: roundPt(w.a),
    b: roundPt(w.b),
    style: o.style,
    level: target,
  }));
  const openings = o.openings ? m.openings.flatMap((op) => attach(op, walls, target) ?? []) : [];
  if (o.openings && openings.length < m.openings.length)
    diff.notes.push(
      m.openings.length - openings.length === 1
        ? '1 door or window sat on no wall and was left out.'
        : `${m.openings.length - openings.length} doors or windows sat on no wall and were left out.`,
    );
  const keepRooms = o.mode === 'replace' && !o.rooms;
  const made = o.rooms ? makeRooms(walls, m.rooms, target, 1) : { rooms: [], skipped: 0 };
  if (made.skipped)
    diff.notes.push(
      `${made.skipped} rooms with slanted walls were left out (plan rooms are rectangles). Their walls are kept.`,
    );
  const items = o.objects ? m.objects.map((ob) => itemOf(ob, target)) : [];
  const gone = new Set(old.walls.map((w) => w.id));
  const goneRooms = new Set(keepRooms ? [] : old.rooms.map((r) => r.id));
  const goneOpenings = new Set(old.openings.map((op) => op.id));
  Object.assign(diff, {
    addWalls: walls.map((w) => ({ a: w.a, b: w.b })),
    removeWalls: old.walls.map((w) => ({ a: w.a, b: w.b })),
    addOpenings: openings.length,
    removeOpenings: goneOpenings.size,
    addRooms: made.rooms.length,
    roomRects: made.rooms.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h })),
    removeRooms: goneRooms.size,
    addItems: items.length,
  });
  const next: Plan = {
    ...base,
    walls: [...base.walls.filter((w) => !gone.has(w.id)), ...walls],
    openings: [...base.openings.filter((op) => !goneOpenings.has(op.id)), ...openings],
    rooms: [...base.rooms.filter((r) => !goneRooms.has(r.id)), ...made.rooms],
    items: [...base.items, ...items],
  };
  return { plan: next, diff, level: target };
}

function snapImport(
  plan: Plan,
  m: Measured,
  o: ImportOptions,
  level: string,
  diff: ImportDiff,
): ImportResult {
  const on = onLevel(plan, level);
  const snapped = snapWallsTo(on.walls, on.rooms, m.walls, o.tol);
  const byId = new Map(snapped.walls.map((w) => [w.id, w]));
  const roomById = new Map(snapped.rooms.map((r) => [r.id, r]));
  const added: Wall[] = o.addMissing
    ? snapped.missing.map((s) => ({
        id: uid(),
        a: roundPt(s.a),
        b: roundPt(s.b),
        style: o.style,
        level,
      }))
    : [];
  diff.moves = snapped.moves;
  diff.addWalls = added.map((w) => ({ a: w.a, b: w.b }));
  if (!snapped.moves.length && !added.length)
    diff.notes.push(
      'No wall is near a measured line, so nothing would move. Try a larger distance.',
    );
  const next: Plan = {
    ...plan,
    walls: [...plan.walls.map((w) => byId.get(w.id) ?? w), ...added],
    rooms: plan.rooms.map((r) => roomById.get(r.id) ?? r),
  };
  return { plan: next, diff, level };
}
