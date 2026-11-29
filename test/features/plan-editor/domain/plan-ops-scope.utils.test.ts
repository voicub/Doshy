import { test } from 'vitest';
import assert from 'node:assert/strict';
import { moveRoomWithContents } from '@/features/plan-editor/domain/plan-ops-room-move.utils';
import {
  createRoomWalls,
  resizeRoom,
} from '@/features/plan-editor/domain/plan-ops-room-shape.utils';
import { roomGroup, onRoomLevel } from '@/features/plan-editor/domain/plan-ops-scope.utils';
import {
  room,
  twoRooms,
  ids,
  twoStoreys,
} from '@test/features/plan-editor/domain/plan-ops.fixture';
import type { Plan } from '@/features/plans/domain/plan.model';

test('moving, resizing or walling a room on one level never touches the other level', () => {
  const plan = twoStoreys();
  const moved = moveRoomWithContents(plan, 'A0', 5, 0);
  for (const kind of ['rooms', 'walls', 'items', 'openings'] as const) {
    const other = (list: { level?: string }[]) => list.filter((e) => e.level === 'L1');
    assert.deepEqual(other(moved[kind]), other(plan[kind]), `${kind} on L1 changed`);
  }
  assert.equal(moved.rooms.find((r) => r.id === 'A0')!.x, 5);
  assert.equal(moved.items.find((i) => i.id === 'i0')!.x, 6);
  assert.equal(moved.items.find((i) => i.id === 'i1')!.x, 1);
  assert.ok(moved.walls.filter((w) => w.level === 'L0').every((w) => w.a.x > 4));
  const resized = resizeRoom(plan, 'A1', 4, 3);
  assert.deepEqual(
    resized.walls.filter((w) => w.level === 'L0'),
    plan.walls.filter((w) => w.level === 'L0'),
  );
  assert.equal(resized.rooms.find((r) => r.id === 'A0')!.w, 3);
  const bare: Plan = { ...plan, walls: [] };
  const walled = createRoomWalls(bare, 'A1');
  assert.equal(walled.walls.length, 4);
  assert.ok(walled.walls.every((w) => w.level === 'L1'));
});

test('a wall on another level does not count as covering an edge', () => {
  const plan = twoStoreys();
  // L0 and L1 have walls at the same coordinates; each level still gets its own east and west walls
  const out = createRoomWalls(plan, 'A1');
  assert.equal(out.walls.filter((w) => w.level === 'L1').length, 4);
  assert.equal(out.walls.filter((w) => w.level === 'L0').length, 2);
});

test('roomGroup is the room plus its own alcoves and nothing else', () => {
  const plan: Plan = {
    rooms: [room('A', 0, 0, 3, 3), room('al', 3, 0, 1, 1, { parent: 'A' }), room('B', 5, 0, 3, 3)],
    walls: [],
    openings: [],
    items: [],
  };
  assert.deepEqual(
    roomGroup(plan, plan.rooms[0]).map((r) => r.id),
    ['A', 'al'],
  );
  assert.deepEqual(
    roomGroup(plan, plan.rooms[1]).map((r) => r.id),
    ['al'],
  );
  assert.deepEqual(
    roomGroup(plan, plan.rooms[2]).map((r) => r.id),
    ['B'],
  );
});

test('onRoomLevel hands the callback only that level and puts its result back beside the other levels', () => {
  const plan = twoStoreys();
  let seen: Plan | undefined;
  const out = onRoomLevel(plan, 'A0', (p) => {
    seen = p;
    return { ...p, items: p.items.map((i) => ({ ...i, x: 9 })) };
  });
  assert.deepEqual(
    seen!.rooms.map((r) => r.id),
    ['A0'],
  );
  assert.deepEqual(
    seen!.items.map((i) => i.id),
    ['i0'],
  );
  assert.equal(out.items.find((i) => i.id === 'i0')!.x, 9);
  assert.equal(out.items.find((i) => i.id === 'i1')!.x, 1);
  assert.equal(out.rooms.length, plan.rooms.length);
});

test('onRoomLevel returns the same plan when the callback changes nothing or the room does not exist', () => {
  const plan = twoStoreys();
  assert.equal(
    onRoomLevel(plan, 'A0', (p) => p),
    plan,
  );
  let called = false;
  assert.equal(
    onRoomLevel(plan, 'nope', (p) => ((called = true), { ...p, items: [] })),
    plan,
  );
  assert.equal(called, false);
});

test('the room operations never mutate the plan they are given', () => {
  const plan = twoRooms();
  const before = structuredClone(plan);
  moveRoomWithContents(plan, 'B', 3, 1, ids());
  resizeRoom(plan, 'A', 4, 4);
  createRoomWalls({ ...plan, walls: [] }, 'A', ids());
  assert.deepEqual(plan, before);
});
