import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  createRoomWalls,
  resizeRoom,
} from '@/features/plan-editor/domain/plan-ops-room-shape.utils';
import { wall, room, twoRooms, ids } from '@test/features/plan-editor/domain/plan-ops.fixture';
import type { Plan } from '@/features/plans/domain/plan.model';

test('resizing a room moves its east and south walls and the corners they meet, not the other walls', () => {
  const plan = twoRooms();
  const bigger = resizeRoom(plan, 'A', 3.5, 3.4);
  const r = bigger.rooms.find((x) => x.id === 'A')!;
  assert.equal(r.w, 3.5);
  assert.equal(r.h, 3.4);
  // the shared east wall of A moved east by 0.5 along with the north/south wall corners that touch it
  assert.deepEqual(bigger.walls.find((w) => w.id === 'mid')!.a, { x: 3.56, y: -0.06 });
  assert.deepEqual(bigger.walls.find((w) => w.id === 'mid')!.b, { x: 3.56, y: 3.46 });
  assert.deepEqual(bigger.walls.find((w) => w.id === 'An')!.b, { x: 3.56, y: -0.06 });
  assert.deepEqual(bigger.walls.find((w) => w.id === 'As')!.b, { x: 3.56, y: 3.46 });
  // the west wall keeps its x and its north end; only its south end follows the new south wall
  assert.deepEqual(
    bigger.walls.find((w) => w.id === 'Aw'),
    { ...plan.walls[1], b: { x: -0.06, y: 3.46 } },
  );
  assert.deepEqual(bigger.items, plan.items);
});

test('shrinking and ignoring bad sizes', () => {
  const plan = twoRooms();
  const smaller = resizeRoom(plan, 'A', 2.5, 3);
  assert.deepEqual(smaller.walls.find((w) => w.id === 'mid')!.a.x, 2.56);
  for (const bad of [0, -1, NaN]) assert.equal(resizeRoom(plan, 'A', bad, 3), plan);
  assert.equal(resizeRoom(plan, 'nope', 3, 3), plan);
});

test('createRoomWalls on a bare room adds four walls on the rectangle expanded by half a wall', () => {
  const plan: Plan = { rooms: [room('R', 0, 0, 3, 2)], walls: [], openings: [], items: [] };
  const out = createRoomWalls(plan, 'R', ids());
  assert.equal(out.walls.length, 4);
  const xs = out.walls.flatMap((w) => [w.a.x, w.b.x]);
  const ys = out.walls.flatMap((w) => [w.a.y, w.b.y]);
  assert.ok(Math.abs(Math.min(...xs) + 0.06) < 1e-9 && Math.abs(Math.max(...xs) - 3.06) < 1e-9);
  assert.ok(Math.abs(Math.min(...ys) + 0.06) < 1e-9 && Math.abs(Math.max(...ys) - 2.06) < 1e-9);
  assert.deepEqual(new Set(out.walls.map((w) => w.id)).size, 4);
});

test('createRoomWalls skips edges that already have a wall and is idempotent', () => {
  const plan = twoRooms();
  const out = createRoomWalls(plan, 'A', ids());
  assert.equal(out, plan); // A already has north, west, south and the shared east wall
  const open: Plan = { ...plan, walls: plan.walls.filter((w) => w.id !== 'As') };
  const fixed = createRoomWalls(open, 'A', ids());
  assert.equal(fixed.walls.length, open.walls.length + 1);
  assert.deepEqual(fixed.walls.at(-1), {
    id: 'n1',
    a: { x: -0.06, y: 3.06 },
    b: { x: 3.06, y: 3.06 },
    style: 'plaster',
  });
  assert.equal(createRoomWalls(fixed, 'A', ids()), fixed);
});

test('createRoomWalls fills only the missing stretch of a partly walled edge', () => {
  const plan: Plan = {
    rooms: [room('R', 0, 0, 4, 2)],
    walls: [wall('part', -0.06, -0.06, 1.5, -0.06)],
    openings: [],
    items: [],
  };
  const out = createRoomWalls(plan, 'R', ids());
  const north = out.walls.filter((w) => w.a.y === -0.06 && w.b.y === -0.06);
  assert.equal(north.length, 2);
  assert.deepEqual(north[1].a, { x: 1.5, y: -0.06 });
  assert.ok(Math.abs(north[1].b.x - 4.06) < 1e-9);
  assert.equal(createRoomWalls(plan, 'nope'), plan);
});

test('resizing and walling never mutate the input plan', () => {
  const plan = twoRooms();
  const before = structuredClone(plan);
  resizeRoom(plan, 'A', 4, 4);
  createRoomWalls({ ...plan, walls: plan.walls.slice(0, 2) }, 'A', ids());
  assert.deepEqual(plan, before);
});
