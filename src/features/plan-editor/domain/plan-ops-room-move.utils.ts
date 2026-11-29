import { WALL_H, WALL_T, normalizeOpening, wallLen } from '@/features/plans/domain/geometry.utils';
import { wallHeight } from '@/features/garden/domain/fences.utils';
import { uid } from '@/core/utils/uid.utils';
import { inside, onRoomLevel, roomGroup } from './plan-ops-scope.utils';
import type { Plan, Pt, Wall } from '@/features/plans/domain/plan.model';

/** Move a room with its walls, openings, alcoves and furniture, all on the room's own level. */
export const moveRoomWithContents = (
  plan: Plan,
  roomId: string,
  dx: number,
  dy: number,
  newId: () => string = uid,
): Plan => onRoomLevel(plan, roomId, (p) => moveRoomOnLevel(p, roomId, dx, dy, newId));

const margin = WALL_T / 2 + 0.02;

type Rect = { x: number; y: number; w: number; h: number };
type Span = [number, number];
/** A stretch of a wall (distance from its a end) that becomes its own wall when a room is pulled out of its neighbours. */
type Piece = { s0: number; s1: number; moved: boolean };

/** Shorter overlaps are a room corner brushing past a crossing wall, not a wall that borders the room. */
const MIN_BORDER = 0.2;
/** Wall pieces shorter than this are dropped instead of leaving zero-length walls behind. */
const MIN_PIECE = 0.01;

const mergeSpans = (spans: Span[]): Span[] => {
  const out: Span[] = [];
  for (const s of [...spans].sort((p, q) => p[0] - q[0])) {
    const last = out.at(-1);
    if (last && s[0] <= last[1] + 1e-9) last[1] = Math.max(last[1], s[1]);
    else out.push([s[0], s[1]]);
  }
  return out;
};

/**
 * The stretches of an axis-aligned wall that run along or inside any of the rectangles (their edges are wall centre lines
 * half a wall thickness outside the floor, hence the margin). Spans are distances from the wall's a end.
 */
function spansAlong(wall: Wall, rects: Rect[]): Span[] {
  const horizontal = wall.a.y === wall.b.y;
  const len = wallLen(wall);
  const a0 = horizontal ? wall.a.x : wall.a.y;
  const dir = (horizontal ? wall.b.x - wall.a.x : wall.b.y - wall.a.y) > 0 ? 1 : -1;
  const c = horizontal ? wall.a.y : wall.a.x;
  const out: Span[] = [];
  for (const r of rects) {
    const [c0, c1, l0, l1] = horizontal
      ? [r.y, r.y + r.h, r.x, r.x + r.w]
      : [r.x, r.x + r.w, r.y, r.y + r.h];
    if (c < c0 - margin || c > c1 + margin) continue;
    const lo = l0 - margin;
    const hi = l1 + margin;
    const [s0, s1] = dir > 0 ? [lo - a0, hi - a0] : [a0 - hi, a0 - lo];
    const span: Span = [Math.max(0, s0), Math.min(len, s1)];
    if (span[1] - span[0] >= Math.min(MIN_BORDER, len)) out.push(span);
  }
  return mergeSpans(out);
}

/**
 * Cut a wall into what leaves with the moving group and what stays. A stretch that borders both the group and
 * another room is shared: the group gets a moved copy and the neighbour keeps the original, so nobody is left open.
 * Null when the wall has nothing to do with the group.
 */
function splitWall(wall: Wall, group: Rect[], others: Rect[]): Piece[] | null {
  const len = wallLen(wall);
  const axisAligned = wall.a.x === wall.b.x || wall.a.y === wall.b.y;
  if (len < MIN_PIECE || !axisAligned) return null;
  const leaving = spansAlong(wall, group);
  if (!leaving.length) return null;
  const staying = spansAlong(wall, others);
  const cuts = [...new Set([0, len, ...leaving.flat(), ...staying.flat()])].sort((p, q) => p - q);
  const has = (spans: Span[], s: number) => spans.some(([lo, hi]) => s >= lo && s <= hi);
  const stay: Span[] = [];
  const go: Span[] = [];
  cuts.slice(1).forEach((end, i) => {
    const start = cuts[i];
    if (end - start < 1e-9) return;
    const mid = (start + end) / 2;
    const moves = has(leaving, mid);
    if (moves) go.push([start, end]);
    if (!moves || has(staying, mid)) stay.push([start, end]);
  });
  return [
    ...mergeSpans(stay).map(([s0, s1]): Piece => ({ s0, s1, moved: false })),
    ...mergeSpans(go).map(([s0, s1]): Piece => ({ s0, s1, moved: true })),
  ].filter((p) => p.s1 - p.s0 >= MIN_PIECE);
}

/**
 * Move a room together with everything that makes it a room: the walls around it, the doors and windows in them,
 * its alcoves and the furniture standing in it. The room is pulled out cleanly: a wall it shares with a neighbour
 * is split, the moving room takes the stretch along its own floor and the neighbour keeps its wall. Doors and windows
 * stay in their wall's piece (a shared door goes with the moving room). Other rooms and their furniture are untouched.
 */
function moveRoomOnLevel(
  plan: Plan,
  roomId: string,
  dx: number,
  dy: number,
  newId: () => string,
): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const group = roomGroup(plan, room);
  const ids = new Set(group.map((r) => r.id));
  const others = plan.rooms.filter((r) => !ids.has(r.id));
  const shift = (p: Pt): Pt => ({ x: p.x + dx, y: p.y + dy });
  const walls: Wall[] = [];
  const openings = [...plan.openings];

  for (const w of plan.walls) {
    const len = wallLen(w);
    const axisAligned = w.a.x === w.b.x || w.a.y === w.b.y;
    if (!axisAligned) {
      // slanted walls cannot be cut along a rectangle: they move whole when both ends are inside the group
      const both =
        group.some((r) => inside(r, w.a, margin)) && group.some((r) => inside(r, w.b, margin));
      walls.push(both ? { ...w, a: shift(w.a), b: shift(w.b) } : w);
      continue;
    }
    const pieces = splitWall(w, group, others);
    if (!pieces?.length) {
      walls.push(w);
      continue;
    }
    const point = (s: number, moved: boolean): Pt => {
      const p =
        s <= 0
          ? w.a
          : s >= len
            ? w.b
            : { x: w.a.x + ((w.b.x - w.a.x) * s) / len, y: w.a.y + ((w.b.y - w.a.y) * s) / len };
      return moved ? shift(p) : p;
    };
    const longest = pieces.reduce(
      (best, p) => (p.s1 - p.s0 > best.s1 - best.s0 + 1e-9 ? p : best),
      pieces[0],
    );
    const made = pieces.map((p) => ({
      p,
      wall: {
        ...w,
        id: p === longest ? w.id : newId(),
        a: point(p.s0, p.moved),
        b: point(p.s1, p.moved),
      },
    }));
    walls.push(...made.map((m) => m.wall));
    if (pieces.length === 1 && pieces[0].s0 <= 0 && pieces[0].s1 >= len) continue; // the whole wall moved: openings keep their place on it
    // openings follow the piece that holds their centre (a moved piece wins where a stretch is shared)
    for (let i = 0; i < openings.length; i++) {
      const o = openings[i];
      if (o.wallId !== w.id) continue;
      const s = o.t * len;
      const holds = (m: (typeof made)[number]) => s >= m.p.s0 - 1e-9 && s <= m.p.s1 + 1e-9;
      const nearest = (m: (typeof made)[number]) =>
        Math.min(Math.abs(s - m.p.s0), Math.abs(s - m.p.s1));
      const home =
        made.find((m) => m.p.moved && holds(m)) ??
        made.find(holds) ??
        made.reduce((best, m) => (nearest(m) < nearest(best) ? m : best));
      const plen = home.p.s1 - home.p.s0;
      openings[i] = normalizeOpening(
        { ...o, wallId: home.wall.id, t: Math.min(1, Math.max(0, (s - home.p.s0) / plen)) },
        plen,
        wallHeight(home.wall, WALL_H),
      );
    }
  }

  return {
    ...plan,
    rooms: plan.rooms.map((r) => (ids.has(r.id) ? { ...r, x: r.x + dx, y: r.y + dy } : r)),
    walls,
    openings: openings.filter((o) => walls.some((w) => w.id === o.wallId)),
    items: plan.items.map((i) =>
      group.some((r) => inside(r, i)) ? { ...i, x: i.x + dx, y: i.y + dy } : i,
    ),
  };
}
