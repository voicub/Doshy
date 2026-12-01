import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  buildWalkWorld,
  isFree,
  standAt,
  stepWalker,
  type Walker,
  type WalkWorld,
} from '@/features/walkthrough/domain/walk-collide.utils';
import {
  hallWallSegs,
  liftGeo,
  stairExitOpen,
} from '@/features/walkthrough/domain/walk-hall.utils';
import { liftArrival, liftSide } from '@/features/walkthrough/domain/walk-lift.utils';
import { mapBounds, mapWalls, roomNameAt } from '@/features/walkthrough/domain/walk-map.utils';
import {
  rideFrame,
  rideTimes,
  type RideTimes,
} from '@/features/walkthrough/domain/walk-ride.utils';
import { hallwayOf, hallwayToPlan, type Hallway } from '@/features/plans/domain/hallway.utils';
import type { HallwayLook, Plan, Room, Wall } from '@/features/plans/domain/plan.model';

const room = (id: string, x: number, y: number, w: number, h: number): Room => ({
  id,
  name: id,
  x,
  y,
  w,
  h,
  floor: 'wood',
  color: '#fff',
});
/** A flat 10 m wide, 3 m deep, its front door in the middle of the north wall, the floor `elevation` metres above the ground. */
const flat = (hallway?: HallwayLook, elevation = 1, extra: Partial<Plan> = {}): Plan => ({
  walls: [
    { id: 'n', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, style: 'plaster' },
    { id: 'e', a: { x: 10, y: 0 }, b: { x: 10, y: 3 }, style: 'plaster' },
    { id: 's', a: { x: 10, y: 3 }, b: { x: 0, y: 3 }, style: 'plaster' },
    { id: 'w', a: { x: 0, y: 3 }, b: { x: 0, y: 0 }, style: 'plaster' },
  ],
  rooms: [room('hall', 0, 0, 10, 3)],
  items: [],
  levels: [{ id: 'L0', name: 'Ground floor', elevation, height: 2.78 }],
  building: { type: 'apartment', ...(hallway ? { hallway } : {}) },
  openings: [{ id: 'd', wallId: 'n', t: 0.5, width: 0.9, height: 2.1, sill: 0, type: 'door' }],
  ...extra,
});
const hallOf = (p: Plan): Hallway => {
  const h = hallwayOf(p);
  assert.ok(h);
  return h;
};
const at = (w: WalkWorld, x: number, y: number): Walker => {
  const s = standAt(w, 'L0', x, y);
  assert.ok(s, `no floor at ${x},${y}`);
  return s;
};
/** Walk toward (tx, ty) in frames of 5 cm, as the app does, and return the whole path. */
function goTo(w: WalkWorld, from: Walker, tx: number, ty: number, maxFrames = 400): Walker[] {
  const path: Walker[] = [];
  let s = from;
  for (let i = 0; i < maxFrames; i++) {
    const d = Math.hypot(tx - s.x, ty - s.y);
    if (d < 0.02) break;
    const k = Math.min(1, 0.05 / d);
    path.push((s = stepWalker(w, s, (tx - s.x) * k, (ty - s.y) * k)));
  }
  return path;
}
/** From inside the flat, out of the front door and into the middle of the corridor. */
const intoCorridor = (w: WalkWorld, h: Hallway): Walker => {
  const mid = hallwayToPlan(h, 0, h.face + h.depth / 2);
  const out = goTo(w, at(w, 5, 2), 5, -0.5);
  const path = goTo(w, out.at(-1)!, mid.x, mid.y);
  return path.at(-1)!;
};
const stairPoint = (h: Hallway, reach = 0) => {
  const xe = h.stairEnd === 1 ? h.x1 : h.x0;
  return hallwayToPlan(h, xe + h.stairEnd * reach, h.face + h.depth / 2);
};

test('a walker goes out of the stairwell door, down its stair to the ground and back up', () => {
  const p = flat();
  const w = buildWalkWorld(p);
  const h = hallOf(p);
  assert.equal(stairExitOpen(h), true);
  const inside = intoCorridor(w, h);
  assert.equal(inside.h, 1);
  const end = stairPoint(h, 4.5);
  const down = goTo(w, inside, end.x, end.y, 600);
  const last = down.at(-1)!;
  assert.equal(last.h, 0, 'on the ground');
  assert.equal(last.ramp, null);
  assert.ok(
    down.some((s) => s.ramp !== null && s.h > 0 && s.h < 1),
    'the stair is a ramp',
  );
  assert.ok(Math.hypot(last.x - end.x, last.y - end.y) < 0.2, 'out in the street');
  const back = goTo(w, last, inside.x, inside.y, 800);
  assert.equal(back.at(-1)!.h, 1, 'back up in the corridor');
  assert.ok(Math.hypot(back.at(-1)!.x - inside.x, back.at(-1)!.y - inside.y) < 0.2);
});

test('a flat on the ground opens straight onto the street through the stairwell door', () => {
  const p = flat(undefined, 0);
  const w = buildWalkWorld(p);
  const h = hallOf(p);
  assert.equal(h.exit.stairs, null);
  const out = goTo(w, intoCorridor(w, h), stairPoint(h, 2).x, stairPoint(h, 2).y);
  assert.equal(out.at(-1)!.h, 0);
  assert.ok(
    Math.hypot(out.at(-1)!.x - stairPoint(h, 2).x, out.at(-1)!.y - stairPoint(h, 2).y) < 0.1,
  );
});

test('a stairwell door held shut stops a walker at the end wall', () => {
  const p = flat({ stairDoor: { state: 'closed' } });
  const w = buildWalkWorld(p);
  const h = hallOf(p);
  assert.equal(stairExitOpen(h), false);
  const stop = goTo(w, intoCorridor(w, h), stairPoint(h, 3).x, stairPoint(h, 3).y, 300).at(-1)!;
  assert.equal(stop.h, 1);
  const wall = stairPoint(h);
  assert.ok(Math.hypot(stop.x - wall.x, stop.y - wall.y) >= 0.2, 'still in the corridor');
  assert.equal(hallWallSegs(h).length, 3);
});

test('a wall outside the stairwell end keeps its door shut: the way out is the lift', () => {
  const wall: Wall = { id: 'x', a: { x: 2, y: -3 }, b: { x: 2, y: 0 }, style: 'plaster' };
  const p = flat(undefined, 1, { walls: [...flat().walls, wall] });
  const h = hallOf(p);
  assert.equal(stairExitOpen(h), false);
  assert.equal(
    buildWalkWorld(p).ramps.some((r) => r.id === 'hall-exit'),
    false,
  );
});

test('the stairwell door opens only the end wall it stands in', () => {
  const h = hallOf(flat());
  const segs = hallWallSegs(h);
  assert.equal(
    segs.length,
    4,
    'far wall, the other end, and the stairwell end in two pieces around the door',
  );
  const gaps = segs.filter((s) => Math.hypot(s.bx - s.ax, s.by - s.ay) < 1);
  assert.equal(gaps.length, 2);
});

test('pressing into the lift door from the corridor or from the street is told apart, and only at the doors', () => {
  const p = flat();
  const h = hallOf(p);
  const g = liftGeo(h)!;
  assert.ok(g);
  const zf = h.face + h.depth;
  const probe = (lx: number, lz: number) => {
    const q = hallwayToPlan(h, lx, lz);
    return liftSide(h, g, q.x, q.y);
  };
  assert.equal(probe(g.lx, zf - 0.28), 'hall');
  assert.equal(probe(g.lx + 0.2, zf - 0.28), 'hall');
  assert.equal(probe(g.lx, zf + 0.12 + 0.28), 'street');
  assert.equal(probe(g.lx, zf - 1.2), null, 'far from the doors');
  assert.equal(probe(g.lx + 1.2, zf - 0.28), null, 'beside the doors');
});

test('a lift that is off or out of order is not there for a walker', () => {
  assert.equal(liftGeo(hallOf(flat({ lift: { on: false } }))), null);
  assert.equal(liftGeo(hallOf(flat({ lift: { state: 'closed' } }))), null);
});

test('the lift sets a walker down free, in the corridor facing the flat or on the street facing out', () => {
  const p = flat();
  const w = buildWalkWorld(p);
  const h = hallOf(p);
  const g = liftGeo(h)!;
  const inHall = liftArrival(w, g, 'hall')!;
  assert.ok(inHall && isFree(w, inHall.level, inHall.x, inHall.y));
  assert.equal(inHall.h, 1, 'at the corridor floor');
  const street = liftArrival(w, g, 'street')!;
  assert.ok(street && isFree(w, street.level, street.x, street.y));
  assert.equal(street.h, 0, 'on the ground');
  assert.notEqual(inHall.yaw, street.yaw);
  assert.ok(Math.abs(Math.abs(inHall.yaw - street.yaw) - Math.PI) < 1e-9, 'opposite ways');
});

test('the mini-map and the room name know the corridor', () => {
  const p = flat();
  const h = hallOf(p);
  const mid = hallwayToPlan(h, 0, h.face + h.depth / 2);
  assert.equal(roomNameAt(p, 'L0', mid.x, mid.y), 'Building hallway');
  assert.equal(roomNameAt(p, 'L0', 5, 8), 'Outside');
  assert.equal(roomNameAt(p, 'L0', 5, 1.5), 'hall');
  const without = mapWalls(
    flat(undefined, 1, { building: { type: 'apartment', entry: 'door' } }),
    'L0',
  ).length;
  assert.equal(mapWalls(p, 'L0').length, without + 4);
  assert.ok(mapBounds(p, 'L0').y0 < -1.5, 'the map reaches the far wall of the corridor');
});

test('the ride has four stages that add up, none under reduced motion, and a slow lift rides longer', () => {
  const full = rideTimes('full', 'normal');
  const stages = (t: RideTimes) => {
    const seen: string[] = [];
    for (let s = 0; s < 20; s += 0.01) {
      const f = rideFrame(s, t).stage;
      if (seen.at(-1) !== f) seen.push(f);
    }
    return seen;
  };
  assert.deepEqual(stages(full), ['dim', 'cabin', 'dark', 'arrive', 'done']);
  assert.deepEqual(stages(rideTimes('none', 'normal')), ['done']);
  const total = (t: RideTimes) => t.dim + t.cabin + t.dark + t.arrive;
  assert.ok(total(rideTimes('full', 'slow')) > total(full));
  assert.ok(total(rideTimes('short', 'normal')) < 1.2, 'Eco has no long fades');
  const open = rideFrame(full.dim + full.cabin - 0.01, full);
  assert.ok(
    open.stage === 'cabin' && open.doors > 0.9,
    'the car doors are open at the end of the cabin stage',
  );
  assert.equal(rideFrame(full.dim + 0.1, full).doors, 0);
});
