import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  HALL_LEN,
  HALL_W,
  HALL_WALL,
  STAIR_DOOR_H,
  STAIR_DOOR_W,
  endWallPieces,
  entrySteps,
  entryOf,
  hallwayOf,
  hallwayProblem,
  hallwayToPlan,
  type Hallway,
} from '@/features/plans/domain/hallway.utils';
import { WALL_CUT_H, WALL_H } from '@/features/plans/domain/geometry.utils';
import { facadeFlat } from '@test/features/plans/domain/hallway.fixture';
import {
  setEntryIn,
  setBuildingTypeIn,
  withDefaultLevels,
} from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { starterPlan } from '@/features/plans/domain/starter-plan.utils';
import {
  LANDING_D,
  MAX_RISER,
  TREAD,
  entranceStairs,
  stairCount,
  type Rect,
} from '@/features/plans/domain/stairs.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
const overlap = (a: Rect, b: Rect) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6;
const aabb = (h: Hallway): Rect => {
  const xs = h.outline.map((p) => p.x);
  const ys = h.outline.map((p) => p.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
};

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
/** A flat 10 m wide, 3 m deep, with its front door in the middle of the north wall. */
const flat = (extra: Partial<Plan> = {}): Plan => ({
  walls: [
    { id: 'n', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, style: 'plaster' },
    { id: 'e', a: { x: 10, y: 0 }, b: { x: 10, y: 3 }, style: 'plaster' },
    { id: 's', a: { x: 10, y: 3 }, b: { x: 0, y: 3 }, style: 'plaster' },
    { id: 'w', a: { x: 0, y: 3 }, b: { x: 0, y: 0 }, style: 'plaster' },
  ],
  rooms: [room('hall', 0, 0, 10, 3)],
  items: [],
  levels: [{ id: 'L0', name: 'Ground floor', elevation: 1, height: 2.78 }],
  building: { type: 'apartment' },
  openings: [{ id: 'd', wallId: 'n', t: 0.5, width: 0.9, height: 2.1, sill: 0, type: 'door' }],
  ...extra,
});

test("the entrance defaults by building type, and plans saved without it or with the old 'street' behave", () => {
  assert.equal(entryOf(undefined), 'hallway');
  assert.equal(entryOf({ type: 'apartment' }), 'hallway');
  assert.equal(entryOf({ type: 'house' }), 'stairs');
  assert.equal(entryOf({ type: 'apartment', entry: 'street' }), 'stairs'); // old name reads as stairs
  assert.equal(entryOf({ type: 'house', entry: 'street' }), 'stairs');
  assert.equal(entryOf({ type: 'house', entry: 'hallway' }), 'hallway');
  assert.equal(entryOf({ type: 'apartment', entry: 'door' }), 'door');
  assert.ok(hallwayOf(flat())); // no `entry` field
  assert.equal(hallwayOf(flat({ building: { type: 'apartment', entry: 'street' } })), null);
  assert.equal(hallwayOf(flat({ building: { type: 'house' } })), null);
});

test('the corridor lies outside the front door, centred, 7 m long and 1.8 m wide', () => {
  const h = hallwayOf(flat())!;
  assert.equal(h.openingId, 'd');
  near(h.x, 5);
  near(h.y, 0);
  assert.deepEqual([h.nx, h.ny], [0, -1]); // the north wall faces -y
  near(h.x1 - h.x0, HALL_LEN);
  near(h.x0, -h.x1); // centred on the door
  near(h.depth, HALL_W);
  const box = aabb(h);
  near(box.w, HALL_LEN);
  near(box.h, HALL_W);
  near(box.x, 1.5);
  assert.ok(box.y + box.h <= -0.06 + 1e-9); // entirely outside the wall's outer face
  near(hallwayToPlan(h, 0, h.face + h.depth / 2).y, -(0.06 + HALL_W / 2)); // straight out from the door
  assert.equal(h.elevation, 1);
});

test('it stops at the facade ends and before a balcony, and gives up when the door is blocked', () => {
  const short = hallwayOf(
    flat({
      walls: flat().walls.map((w) =>
        w.id === 'n' ? { ...w, a: { x: 3, y: 0 }, b: { x: 7.5, y: 0 } } : w,
      ),
    }),
  )!;
  near(short.x1 - short.x0, 4.5 - 2 * 0.12); // the facade's length minus the two end walls
  const balcony = hallwayOf(
    flat({ rooms: [room('hall', 0, 0, 10, 3), room('Balcony', 7.5, -2, 3, 2)] }),
  )!;
  assert.ok(balcony.x0 > -3.5 + 0.5); // local x runs west here, the balcony is on that side
  assert.ok(!overlap(aabb(balcony), { x: 7.5, y: -2, w: 3, h: 2 }));
  const blocked = flat({
    walls: [
      ...flat().walls,
      { id: 'fence', a: { x: 3, y: -1 }, b: { x: 7, y: -1 }, style: 'plaster' },
    ],
  }); // a wall right across the door
  assert.equal(hallwayOf(blocked), null);
  assert.equal(entranceStairs(blocked).length, 1); // so the door keeps its steps
});

test("it never overlaps another wall of the level, and keeps the front door's neighbours out of its features", () => {
  const plan = flat({
    walls: [
      ...flat().walls,
      { id: 'wing', a: { x: 8.5, y: 0 }, b: { x: 8.5, y: -3 }, style: 'plaster' },
    ],
    openings: [
      ...flat().openings,
      { id: 'win', wallId: 'n', t: 0.8, width: 1.2, height: 1.2, sill: 0.9, type: 'window' },
    ],
  });
  const h = hallwayOf(plan)!;
  const wing: Rect = { x: 8.5 - 0.06, y: -3, w: 0.12, h: 3 };
  assert.ok(!overlap({ x: h.shell.x, y: h.shell.y, w: h.shell.w, h: h.shell.h }, wing));
  const doorAt = h.spans.every(([a, b]) => b <= -0.45 || a >= 0.45);
  assert.ok(doorAt, "the front door's stretch of wall is never a free span");
  for (const f of h.features.filter((f) => f.wall === 'near'))
    assert.ok(h.spans.some(([a, b]) => f.x >= a && f.x <= b));
});

test("the corridor carries a stairwell door, a lift and two or three neighbours' doors", () => {
  const h = hallwayOf(flat())!;
  const kinds = h.features.map((f) => f.kind);
  assert.ok(kinds.includes('stairwell') && kinds.includes('lift') && kinds.includes('window'));
  const neighbours = h.features.filter((f) => f.kind === 'neighbour');
  assert.ok(neighbours.length >= 2 && neighbours.length <= 3);
  assert.equal(neighbours.filter((f) => f.mat).length, 1);
  for (const f of h.features.filter((f) => f.wall === 'far')) assert.ok(f.x > h.x0 && f.x < h.x1);
});

test("the starter flat gets its corridor outside the hall's north door, clear of every room", () => {
  const plan = starterPlan();
  const h = hallwayOf(plan)!;
  assert.ok(h);
  assert.deepEqual([h.nx, h.ny], [0, -1]);
  const door = plan.openings.find((o) => o.id === h.openingId)!;
  near(door.width, 0.9);
  near(h.x, 4.04, 0.01);
  for (const r of plan.rooms) assert.ok(!overlap(aabb(h), r), r.name);
  assert.ok(entranceStairs(withDefaultLevels(plan)).some((s) => s.openingId === h.openingId)); // the raised flat's stairs option still has its steps
  assert.equal(entrySteps(plan).length, 0); // hallway: no steps at the corridor door
  assert.equal(hallwayOf(setEntryIn(plan, 'stairs')), null);
  assert.equal(entrySteps(setEntryIn(plan, 'stairs')).length, 1);
});

test('the three entrances: hallway has a corridor and no steps, stairs has steps, door has neither', () => {
  const plan = flat();
  const modes = (['hallway', 'stairs', 'door'] as const).map((entry) => {
    const p = { ...plan, building: { type: 'apartment' as const, entry } };
    return [entry, !!hallwayOf(p), entrySteps(p).length] as const;
  });
  assert.deepEqual(modes, [
    ['hallway', true, 0],
    ['stairs', false, 1],
    ['door', false, 0],
  ]);
  const house = (entry?: 'hallway' | 'stairs' | 'door') => ({
    ...plan,
    building: { type: 'house' as const, ...(entry ? { entry } : {}) },
  });
  assert.ok(!hallwayOf(house()) && entrySteps(house()).length === 1); // house default: stairs
  assert.ok(hallwayOf(house('hallway'))); // a house may choose the corridor too
  assert.equal(entrySteps(house('door')).length, 0);
  const ground = house(); // at ground level stairs make nothing
  ground.levels = [{ id: 'L0', name: 'Ground', elevation: 0, height: 2.78 }];
  assert.equal(entrySteps(ground).length, 0);
});

test('choosing the entrance is a plain building edit that never writes the old name', () => {
  const plan = flat();
  assert.equal(setEntryIn(plan, 'hallway'), plan); // already the default
  const stairs = setEntryIn(plan, 'stairs');
  assert.equal(stairs.building!.entry, 'stairs');
  assert.equal(plan.building!.entry, undefined);
  assert.equal(setEntryIn(stairs, 'stairs'), stairs);
  assert.equal(setEntryIn(stairs, 'door').building!.entry, 'door');
  assert.equal(setBuildingTypeIn(stairs, 'house').building!.entry, 'stairs');
  const old = { ...plan, building: { type: 'apartment' as const, entry: 'street' as const } }; // saved before the rename
  assert.equal(setEntryIn(old, 'stairs'), old);
  assert.equal(setEntryIn(old, 'door').building!.entry, 'door');
});

test('a facade a hair off straight (a hand-drawn wall) still gets its corridor and the door loses its steps', () => {
  const plan = flat();
  // the north wall's far end is 1 cm off the line: about 0.06 degrees
  const tilted: Plan = {
    ...plan,
    walls: plan.walls.map((w) => (w.id === 'n' ? { ...w, b: { x: 10, y: 0.01 } } : w)),
  };
  assert.ok(hallwayOf(tilted), 'the corridor is built');
  assert.equal(hallwayProblem(tilted), null);
  assert.deepEqual(entrySteps(tilted), []);
});

test('a facade at a real angle has no corridor (it is not a straight entrance wall) and the editor says so', () => {
  const plan = flat();
  const slanted: Plan = {
    ...plan,
    walls: plan.walls.map((w) => (w.id === 'n' ? { ...w, b: { x: 10, y: 1 } } : w)),
  };
  assert.equal(hallwayOf(slanted), null);
  assert.equal(hallwayProblem(slanted), 'no-door');
});

test('hallwayProblem names what stops the corridor, and is silent when it is not the chosen entrance', () => {
  assert.equal(hallwayProblem(flat()), null);
  assert.equal(hallwayProblem(flat({ openings: [] })), 'no-door');
  assert.equal(hallwayProblem(setEntryIn(flat(), 'stairs')), null);
});

const ends = ['left', 'right'] as const;
const hallOf = (quarters: number, end: 'left' | 'right', elevation = 1): Hallway => {
  const h = hallwayOf(facadeFlat(quarters, elevation, { stairDoor: { end } }));
  assert.ok(h);
  return h;
};

test('the stairwell end wall has its doorway cut out (a piece each side, one over it), at either end and on every facade', () => {
  for (const quarters of [0, 1, 2, 3])
    for (const end of ends) {
      const h = hallOf(quarters, end);
      const zc = h.face + h.depth / 2;
      const pieces = endWallPieces(h, h.stairEnd, WALL_H);
      assert.equal(pieces.length, 3, `${quarters} ${end}`);
      const [side0, side1, lintel] = pieces;
      near(side0.z0, h.face);
      near(side0.z1, zc - STAIR_DOOR_W / 2);
      near(side1.z0, zc + STAIR_DOOR_W / 2);
      near(side1.z1, h.face + h.depth);
      for (const p of [side0, side1]) assert.deepEqual([p.y0, p.y1], [0, WALL_H]);
      near(lintel.z0, side0.z1);
      near(lintel.z1, side1.z0);
      assert.deepEqual([lintel.y0, lintel.y1], [STAIR_DOOR_H, WALL_H]);
      // the doorway is the one hole: pieces and the doorway add up to the wall's length, and the opening is as wide as the door
      near(side0.z1 - side0.z0 + (side1.z1 - side1.z0) + STAIR_DOOR_W, h.depth);
      // the far end is a whole wall
      assert.deepEqual(endWallPieces(h, -h.stairEnd as 1 | -1, WALL_H), [
        { z0: h.face, z1: h.face + h.depth, y0: 0, y1: WALL_H },
      ]);
    }
});

test('at the cut-away height the doorway has no lintel, and a doorway that is blocked is a whole wall', () => {
  const h = hallOf(0, 'left');
  assert.equal(endWallPieces(h, h.stairEnd, WALL_CUT_H).length, 2, 'two pieces, the gap between');
  const blocked = facadeFlat(0, 1, { stairDoor: { end: 'left' } });
  blocked.walls.push({ id: 'x', a: { x: 2, y: -3 }, b: { x: 2, y: 0 }, style: 'plaster' });
  const shut = hallwayOf(blocked)!;
  assert.equal(shut.exit.clear, false);
  assert.equal(endWallPieces(shut, shut.stairEnd, WALL_H).length, 1);
  assert.equal(shut.exit.stairs?.count, 6, 'the stair is still worked out');
});

test('the stair outside the stairwell door: step count, rise, run, width and where it stands, at every elevation, end and facade', () => {
  for (const quarters of [0, 1, 2, 3])
    for (const end of ends)
      for (const elevation of [0, 0.2, 1.0]) {
        const h = hallOf(quarters, end, elevation);
        const st = h.exit.stairs;
        if (elevation === 0) {
          assert.equal(st, null, 'a flat on the ground opens onto the street');
          continue;
        }
        assert.ok(st);
        const count = stairCount(elevation);
        assert.equal(st.count, count);
        assert.ok(st.riser <= MAX_RISER + 1e-9 && st.riser > 0.05, `riser ${st.riser}`);
        near(st.riser * count, elevation);
        assert.equal(st.blocks.length, count, 'a landing and the treads below it');
        near(st.blocks[0].s1 - st.blocks[0].s0, LANDING_D);
        near(st.blocks[0].top, elevation - 0.02);
        near(st.blocks.at(-1)!.s1, LANDING_D + (count - 1) * TREAD);
        for (let i = 1; i < count; i++) near(st.blocks[i].top, elevation - i * st.riser);
        near(st.width, STAIR_DOOR_W + 0.5);
        // it stands on the middle of the end wall, in line with the doorway, and leads away from the corridor
        const xe = h.stairEnd === 1 ? h.x1 : h.x0;
        const zc = h.face + h.depth / 2;
        const mid = hallwayToPlan(h, xe + (h.stairEnd * HALL_WALL) / 2, zc);
        near(st.x, mid.x);
        near(st.y, mid.y);
        const out = hallwayToPlan(h, xe + h.stairEnd, zc);
        const into = hallwayToPlan(h, xe, zc);
        near(st.nx, out.x - into.x);
        near(st.ny, out.y - into.y);
      }
});
