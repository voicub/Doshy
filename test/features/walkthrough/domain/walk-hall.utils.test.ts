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
import {
  HALL_WALL,
  STAIR_DOOR_W,
  hallwayOf,
  hallwayToPlan,
  planToHallway,
  type Hallway,
} from '@/features/plans/domain/hallway.utils';
import type { HallwayLook, Plan, Room, Wall } from '@/features/plans/domain/plan.model';
import { facadeFlat } from '@test/features/plans/domain/hallway.fixture';
import { drive } from '@test/features/walkthrough/domain/walk-drive.harness';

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

// ---- climbing back up from the street ----

type Stair = { p: Plan; w: WalkWorld; h: Hallway; foot: number };
/** A flat whose stairwell door is on the given end and facade, the world a walker sees, and how far from the end wall's inner face the foot of the stair is. */
function stairOf(
  quarters: number,
  end: 'left' | 'right',
  elevation = 1,
  look: HallwayLook = {},
): Stair {
  const p = facadeFlat(quarters, elevation, { ...look, stairDoor: { end, ...look.stairDoor } });
  const h = hallOf(p);
  const run = h.exit.stairs?.blocks.at(-1)?.s1 ?? 0;
  return { p, w: buildWalkWorld(p), h, foot: run + HALL_WALL };
}
/** A spot `out` metres outward from the stairwell end wall's inner face (negative: inside the corridor) and `side` metres across the stair from its middle. */
const stairSpot = (h: Hallway, out: number, side: number) => {
  const xe = h.stairEnd === 1 ? h.x1 : h.x0;
  return hallwayToPlan(h, xe + h.stairEnd * out, h.face + h.depth / 2 + side);
};
const ground = (w: WalkWorld, p: { x: number; y: number }): Walker => {
  const s = standAt(w, 'L0', p.x, p.y);
  assert.ok(s, `no ground at ${p.x},${p.y}`);
  return s;
};
/** On the corridor's own floor: inside its walls, not on a stair. */
const inCorridor = (h: Hallway, s: Walker): boolean => {
  const q = planToHallway(h, s.x, s.y);
  return (
    s.ramp === null &&
    s.h === h.elevation &&
    q.x > h.x0 &&
    q.x < h.x1 &&
    q.z > h.face &&
    q.z < h.face + h.depth
  );
};

test('climbing back up from the street: from anywhere across the stair, at any heading to the door, walking or running, slow frames or fast', () => {
  const { w, h, foot } = stairOf(1, 'right');
  for (const fps of [30, 144])
    for (const sprint of [false, true])
      for (const side of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6])
        for (const aim of [-0.6, 0, 0.6]) {
          const path = drive(
            w,
            ground(w, stairSpot(h, foot + 1.5, side)),
            stairSpot(h, -1.5, aim),
            {
              fps,
              sprint,
            },
          );
          assert.ok(
            inCorridor(h, path.at(-1)!.walker),
            `fps ${fps} sprint ${sprint} from ${side} aiming ${aim}: stopped at h ${path.at(-1)!.walker.h}`,
          );
        }
});

test('climbing back up when the approach is steered by hand, hopping on the way, and when the walker slides into the foot along its side', () => {
  const { w, h, foot } = stairOf(3, 'left');
  for (const sprint of [false, true]) {
    const hop = drive(w, ground(w, stairSpot(h, foot + 2, 0.3)), stairSpot(h, -1.5, 0), {
      sprint,
      jumpEvery: 7,
    });
    assert.ok(
      hop.some((b) => inCorridor(h, b.walker)),
      `hopping, sprint ${sprint}`,
    );
    // a start wide of the stair aiming at its middle meets the foot at the side: it must slide in, not stand against the side of the steps
    for (const [side, aim] of [
      [-0.8, -0.6],
      [-0.8, -0.3],
      [0.8, 0.2],
      [0.8, 0.6],
    ])
      assert.ok(
        inCorridor(
          h,
          drive(w, ground(w, stairSpot(h, foot + 1.7, side)), stairSpot(h, -1.5, aim), {
            sprint,
          }).at(-1)!.walker,
        ),
        `slid in from ${side} aiming ${aim}`,
      );
    const steered = drive(w, ground(w, stairSpot(h, foot + 2, 0.5)), stairSpot(h, -1.5, 0), {
      steer: true,
      sprint,
    });
    assert.ok(inCorridor(h, steered.at(-1)!.walker), 'steered');
  }
});

test('out through the stairwell door, down to the street and back up into the corridor, again and again: every facade, either end, every elevation, the door auto or held open', () => {
  for (const quarters of [0, 1, 2, 3])
    for (const end of ['left', 'right'] as const)
      for (const elevation of [0, 0.2, 1.0])
        for (const state of ['auto', 'open'] as const) {
          const { w, h, foot } = stairOf(quarters, end, elevation, { stairDoor: { state } });
          const where = `facade ${quarters} ${end} ${elevation} m ${state}`;
          let at = ground(w, hallwayToPlan(h, 0, h.face + h.depth / 2));
          assert.equal(at.h, elevation, where);
          for (let round = 0; round < 2; round++) {
            const street = stairSpot(h, foot + 2, 0);
            const down = drive(w, at, street, { steer: true, sprint: round === 1 });
            at = down.at(-1)!.walker;
            assert.equal(at.h, 0, `${where}: down on the street`);
            assert.equal(at.ramp, null, where);
            if (elevation > 0.01)
              assert.ok(
                down.some((b) => b.walker.ramp !== null),
                `${where}: the stair is a ramp`,
              );
            const back = drive(w, at, hallwayToPlan(h, 0, h.face + h.depth / 2), {
              steer: true,
              sprint: round === 1,
            });
            at = back.at(-1)!.walker;
            assert.ok(inCorridor(h, at), `${where}: back in the corridor, round ${round}`);
          }
        }
});

test('the floor under the walker is the floor as drawn: level on the doorway and the landing, climbing over the treads, never a riser off', () => {
  const { w, h, foot } = stairOf(2, 'left');
  const st = h.exit.stairs!;
  const path = drive(w, ground(w, stairSpot(h, foot + 1, 0)), stairSpot(h, -1, 0), {
    seconds: 30,
  }).map((b) => b.walker);
  const xe = h.stairEnd === 1 ? h.x1 : h.x0;
  const outward = (s: Walker) => (planToHallway(h, s.x, s.y).x - xe) * h.stairEnd - HALL_WALL; // from the end wall's outer face, as the stair is measured
  let last = -1;
  let sawTreads = false;
  for (const s of path) {
    assert.ok(s.h >= last - 1e-9, 'the floor never drops on the way up');
    last = s.h;
    if (s.ramp === null && s.h === 0) continue; // still on the street
    const out = outward(s);
    if (out <= st.blocks[0].s1)
      assert.ok(Math.abs(s.h - h.elevation) < 1e-9, `level at ${out} m: ${s.h}`);
    else {
      sawTreads = true;
      const drawn = st.blocks.find((b) => out >= b.s0 && out < b.s1)?.top ?? 0;
      assert.ok(
        Math.abs(s.h - drawn) <= st.riser + 0.03,
        `${s.h} against the step at ${out} m, ${drawn}`,
      );
    }
  }
  assert.ok(sawTreads);
  assert.equal(path.at(-1)!.h, h.elevation);
});

test('a stairwell door held shut: its stair is still walked up to the door, and no further, from the street', () => {
  const { w, h, foot } = stairOf(0, 'left', 1, { stairDoor: { state: 'closed' } });
  assert.equal(stairExitOpen(h), false);
  assert.ok(
    w.ramps.some((r) => r.id === 'hall-exit'),
    'the stair is drawn, so it can be climbed',
  );
  const path = drive(w, ground(w, stairSpot(h, foot + 1.5, 0)), stairSpot(h, -1.5, 0)).map(
    (b) => b.walker,
  );
  const end = path.at(-1)!;
  assert.ok(end.h > 0.9, `up on the landing: ${end.h}`);
  assert.ok(!inCorridor(h, end), 'the shut door stops the walker outside it');
  assert.ok(path.every((s) => !inCorridor(h, s)));
});

test('the exit ramp is the stair as drawn: a gate as wide as the door in a wider stair, and a landing that runs through the wall', () => {
  const { w, h } = stairOf(0, 'left');
  const r = w.ramps.find((q) => q.id === 'hall-exit')!;
  assert.equal(r.gate?.clear, STAIR_DOOR_W);
  assert.ok(r.wid > STAIR_DOOR_W, 'the stair is wider than the door');
  assert.ok(
    r.landing! >= (h.exit.stairs?.blocks[0].s1 ?? 0) + HALL_WALL,
    'the landing runs through the wall',
  );
});
