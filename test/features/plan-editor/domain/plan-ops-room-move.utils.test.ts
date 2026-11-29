import { test } from 'vitest';
import assert from 'node:assert/strict';
import { moveRoomWithContents } from '@/features/plan-editor/domain/plan-ops-room-move.utils';
import { roomGroup } from '@/features/plan-editor/domain/plan-ops-scope.utils';
import { WALL_T, projectOnWall, wallLen } from '@/features/plans/domain/geometry.utils';
import { collisionWalls } from '@/features/plan-editor/domain/placement.utils';
import { starterPlan } from '@/features/plans/domain/starter-plan.utils';
import {
  wall,
  room,
  item,
  twoRooms,
  ids,
} from '@test/features/plan-editor/domain/plan-ops.fixture';
import type { Item, Plan, Pt, Room, Wall } from '@/features/plans/domain/plan.model';

test("moving a room carries its walls, doors, windows and furniture and leaves the neighbour's furniture", () => {
  const plan = twoRooms();
  const moved = moveRoomWithContents(plan, 'B', 10, 2);
  const b = moved.rooms.find((r) => r.id === 'B')!;
  assert.ok(Math.abs(b.x - 13.12) < 1e-9 && b.y === 2 && b.w === 3 && b.h === 3);
  assert.deepEqual(
    moved.rooms.find((r) => r.id === 'A'),
    plan.rooms[0],
  );
  assert.deepEqual(
    moved.items.find((i) => i.id === 'b1'),
    { ...plan.items[1], x: 14.5, y: 3.5 },
  );
  assert.deepEqual(
    moved.items.find((i) => i.id === 'a1'),
    plan.items[0],
  );
  for (const id of ['Bn', 'Be', 'Bs']) {
    const was = plan.walls.find((w) => w.id === id)!;
    const now = moved.walls.find((w) => w.id === id)!;
    assert.deepEqual(now.a, { x: was.a.x + 10, y: was.a.y + 2 });
  }
  assert.deepEqual(
    moved.walls.find((w) => w.id === 'An'),
    plan.walls[0],
  ); // A's own outer walls stay
  // openings are attached to their wall, so they travel with it and keep their size
  assert.deepEqual(moved.openings, plan.openings);
});

test('moving a room moves its alcove too', () => {
  const plan = twoRooms();
  plan.rooms.push(room('B2', 6.12, 0, 1, 1, { parent: 'B' }));
  plan.walls.push(wall('B2e', 7.2, -0.06, 7.2, 1.06));
  const moved = moveRoomWithContents(plan, 'B', 1, 1);
  assert.equal(moved.rooms.find((r) => r.id === 'B2')!.x, 7.12);
  assert.deepEqual(moved.walls.find((w) => w.id === 'B2e')!.a, { x: 8.2, y: 0.94 });
});

test('moving an unknown room changes nothing', () => {
  const plan = twoRooms();
  assert.equal(moveRoomWithContents(plan, 'nope', 1, 1), plan);
});

// ---- detaching a room from its neighbours ----

const centre = (plan: Plan, o: Plan['openings'][number]): Pt => {
  const w = plan.walls.find((x) => x.id === o.wallId)!;
  return { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t };
};
const distToWall = (w: Wall, p: Pt) => projectOnWall(w, p).dist;

/** Every point along the edges of the rectangles (except edges shared between rectangles of the group) lies on a wall. */
function enclosed(plan: Plan, rects: Room[]): string[] {
  const gaps: string[] = [];
  // solid items (structural columns) are part of the building: they close a gap as a wall does
  const covered = (p: Pt) =>
    collisionWalls(plan).some((w) => distToWall(w, p) <= (w.thickness ?? WALL_T) / 2 + 0.02);
  for (const r of rects) {
    const edges: [string, Pt, Pt][] = [
      ['north', { x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }],
      ['south', { x: r.x, y: r.y + r.h }, { x: r.x + r.w, y: r.y + r.h }],
      ['west', { x: r.x, y: r.y }, { x: r.x, y: r.y + r.h }],
      ['east', { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }],
    ];
    for (const [name, a, b] of edges) {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05);
      for (let i = 1; i < n; i++) {
        const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
        const shared = rects.some(
          (o) =>
            o !== r &&
            p.x >= o.x - 1e-6 &&
            p.x <= o.x + o.w + 1e-6 &&
            p.y >= o.y - 1e-6 &&
            p.y <= o.y + o.h + 1e-6,
        );
        if (!shared && !covered(p)) {
          gaps.push(`${r.name} ${name}`);
          break;
        }
      }
    }
  }
  return gaps;
}

const roomNamed = (plan: Plan, name: string) => plan.rooms.find((r) => r.name === name)!;
const inRect = (r: Room, i: Item) =>
  i.x >= r.x && i.x <= r.x + r.w && i.y >= r.y && i.y <= r.y + r.h;

/** The checks every room move must pass: moved room enclosed, neighbours still enclosed, openings attached and not displaced, no stubs, furniture conserved. */
function assertCleanMove(before: Plan, after: Plan, name: string, dx: number, dy: number) {
  const mover = roomNamed(before, name);
  const group = roomGroup(before, mover);
  const movedGroup = roomGroup(after, roomNamed(after, name));
  assert.deepEqual(enclosed(after, movedGroup), enclosed(before, group), 'moved room is open');
  for (const other of before.rooms.filter((r) => !group.includes(r) && !r.parent)) {
    const same = roomNamed(after, other.name);
    assert.deepEqual(
      enclosed(after, roomGroup(after, same)),
      enclosed(before, roomGroup(before, other)),
      `${other.name} was torn open`,
    );
  }
  assert.equal(after.openings.length, before.openings.length);
  for (const o of before.openings) {
    const now = after.openings.find((x) => x.id === o.id)!;
    const wall = after.walls.find((w) => w.id === now.wallId);
    assert.ok(wall, 'opening lost its wall');
    const was = centre(before, o);
    const at = centre(after, now);
    assert.ok(distToWall(wall, at) < 1e-6);
    const stayed = Math.hypot(at.x - was.x, at.y - was.y) < 0.1;
    const travelled = Math.hypot(at.x - was.x - dx, at.y - was.y - dy) < 0.1;
    assert.ok(
      stayed || travelled,
      `opening ${o.id} jumped to ${at.x.toFixed(2)},${at.y.toFixed(2)}`,
    );
    assert.deepEqual(
      { w: now.width, h: now.height, s: now.sill, e: now.entity, type: now.type },
      { w: o.width, h: o.height, s: o.sill, e: o.entity, type: o.type },
    );
  }
  for (const w of after.walls) assert.ok(wallLen(w) > 0.05, 'zero-length wall');
  assert.equal(after.items.length, before.items.length);
  for (const i of before.items) {
    const now = after.items.find((x) => x.id === i.id)!;
    const goes = group.some((r) => inRect(r, i));
    assert.ok(
      Math.abs(now.x - i.x - (goes ? dx : 0)) < 1e-9 &&
        Math.abs(now.y - i.y - (goes ? dy : 0)) < 1e-9,
      `item ${i.kind} ${goes ? 'should have moved' : 'should have stayed'}`,
    );
  }
}

test('the starter plan is enclosed to begin with (so the move checks mean something)', () => {
  const plan = starterPlan();
  for (const name of ['Office', 'Bathroom', 'Bedroom'])
    assert.deepEqual(enclosed(plan, roomGroup(plan, roomNamed(plan, name))), [], name);
});

test('moving the Bathroom by (3, 2) carries its walls and leaves the Bedroom and Office closed', () => {
  const before = starterPlan();
  const after = moveRoomWithContents(before, roomNamed(before, 'Bathroom').id, 3, 2);
  const bath = roomNamed(after, 'Bathroom');
  assert.ok(Math.abs(bath.x - (roomNamed(before, 'Bathroom').x + 3)) < 1e-9);
  assertCleanMove(before, after, 'Bathroom', 3, 2);
  assert.ok(
    after.walls.length > before.walls.length,
    'the shared walls were split, not dragged away',
  );
  const moved = before.items.filter((i) => inRect(roomNamed(before, 'Bathroom'), i));
  assert.ok(moved.length >= 3);
});

test('moving the Bedroom with its alcove by (-1.5, 0.5) keeps every room closed, then moving back restores the rooms', () => {
  const before = starterPlan();
  const bed = roomNamed(before, 'Bedroom');
  const after = moveRoomWithContents(before, bed.id, -1.5, 0.5);
  assertCleanMove(before, after, 'Bedroom', -1.5, 0.5);
  assert.ok(
    Math.abs(roomNamed(after, 'Bedroom alcove').x - (roomNamed(before, 'Bedroom alcove').x - 1.5)) <
      1e-9,
  );
  const back = moveRoomWithContents(after, bed.id, 1.5, -0.5);
  for (const r of before.rooms) {
    const now = back.rooms.find((x) => x.id === r.id)!;
    assert.ok(
      Math.abs(now.x - r.x) < 1e-9 && Math.abs(now.y - r.y) < 1e-9,
      `${r.name} did not return`,
    );
  }
  // furniture of another room that the bedroom was dropped on top of is picked up by it, so only check the rest
  const landedOn = (i: Item) =>
    roomGroup(after, roomNamed(after, 'Bedroom')).some((r) => inRect(r, i)) &&
    !roomGroup(before, bed).some((r) => inRect(r, i));
  for (const i of before.items.filter((x) => !landedOn(x))) {
    const now = back.items.find((x) => x.id === i.id)!;
    assert.ok(
      Math.abs(now.x - i.x) < 1e-9 && Math.abs(now.y - i.y) < 1e-9,
      `${i.kind} did not return`,
    );
  }
  assert.deepEqual(enclosed(back, roomGroup(back, roomNamed(back, 'Bedroom'))), []);
});

test('every starter room can be moved without tearing any room open', () => {
  const before = starterPlan();
  for (const r of before.rooms.filter((x) => !x.parent)) {
    const after = moveRoomWithContents(before, r.id, 2.5, -1.25);
    assert.deepEqual(
      enclosed(after, roomGroup(after, roomNamed(after, r.name))),
      enclosed(before, roomGroup(before, r)),
      `${r.name} moved open`,
    );
    for (const o of before.rooms.filter((x) => !x.parent && x.id !== r.id)) {
      // the hall/living pair is open to each other by design, every other neighbour must stay closed on its own walls
      const gaps = enclosed(after, roomGroup(after, roomNamed(after, o.name)));
      const was = enclosed(before, roomGroup(before, roomNamed(before, o.name)));
      assert.deepEqual(gaps, was, `${o.name} changed when ${r.name} moved`);
    }
    assert.equal(after.openings.length, before.openings.length);
  }
});

test('a wall the move splits keeps its id on its longest piece, and unrelated walls are untouched', () => {
  const before = starterPlan();
  const after = moveRoomWithContents(before, roomNamed(before, 'Bathroom').id, 3, 2);
  const ids = after.walls.map((w) => w.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const w of before.walls)
    if (!after.walls.some((x) => x.id === w.id)) assert.fail(`wall ${w.id} disappeared`);
  const hallWall = before.walls.find((w) => w.a.x === w.b.x && w.a.x < 0)!;
  assert.deepEqual(
    after.walls.find((w) => w.id === hallWall.id),
    hallWall,
  );
});

test('a move leaves a slanted wall alone unless both its ends are in the room', () => {
  const plan: Plan = {
    rooms: [room('R', 0, 0, 3, 3)],
    walls: [wall('s', 5, 5, 7, 6), wall('in', 0.5, 0.5, 2, 2.5)],
    openings: [],
    items: [],
  };
  const out = moveRoomWithContents(plan, 'R', 1, 1);
  assert.deepEqual(out.walls[0], plan.walls[0]);
  assert.deepEqual(out.walls[1].a, { x: 1.5, y: 1.5 });
});

test('furniture inside the room moves even where another room overlaps it', () => {
  const plan: Plan = {
    rooms: [room('A', 0, 0, 4, 4), room('B', 1, 1, 1, 1)],
    walls: [],
    openings: [],
    items: [item('x', 1.5, 1.5), item('y', 3.5, 3.5), item('z', 6, 6)],
  };
  const out = moveRoomWithContents(plan, 'A', 10, 0);
  assert.deepEqual(
    out.items.map((i) => i.x),
    [11.5, 13.5, 6],
  );
});

test('moving a room never mutates the input plan and a zero shift keeps every position', () => {
  const plan = twoRooms();
  const before = structuredClone(plan);
  const same = moveRoomWithContents(plan, 'B', 0, 0, ids());
  moveRoomWithContents(plan, 'B', 10, 2, ids());
  assert.deepEqual(plan, before);
  assert.deepEqual(same.rooms, plan.rooms);
  assert.deepEqual(same.items, plan.items);
});
