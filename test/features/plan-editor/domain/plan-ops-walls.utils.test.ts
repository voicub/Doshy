import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  outwardFacing,
  resizeWall,
  wallSides,
} from '@/features/plan-editor/domain/plan-ops-walls.utils';
import { wall, room, twoRooms } from '@test/features/plan-editor/domain/plan-ops.fixture';
import type { Plan } from '@/features/plans/domain/plan.model';

test('resizeWall moves the b end along the wall and keeps openings at their distance from the a end', () => {
  const plan = twoRooms();
  const longer = resizeWall(plan, 'As', 5);
  assert.deepEqual(longer.walls.find((w) => w.id === 'As')!.b, { x: 4.94, y: 3.06 });
  assert.deepEqual(longer.walls.find((w) => w.id === 'As')!.a, { x: -0.06, y: 3.06 });
  // diagonal walls keep their direction
  const diag: Plan = {
    ...plan,
    walls: [wall('d', 0, 0, 3, 4)],
    openings: [{ id: 'o', wallId: 'd', t: 0.2, width: 1, type: 'window', sill: 0.9, height: 1.2 }],
  };
  const d = resizeWall(diag, 'd', 10);
  assert.deepEqual(d.walls[0].b, { x: 6, y: 8 });
  assert.ok(Math.abs(d.openings[0].t - 0.1) < 1e-9); // centre stayed 1 m from the a end of a wall that doubled
  // shorter wall squeezes its opening to fit; invalid lengths change nothing
  const short = resizeWall(diag, 'd', 0.6);
  assert.ok(short.openings[0].width <= 0.6 + 1e-9);
  for (const bad of [0, -2, NaN, 0.05]) assert.equal(resizeWall(diag, 'd', bad), diag);
});

test('an exterior opening faces the compass direction of its outward side', () => {
  const base: Plan = {
    rooms: [room('R', 0, 0, 3, 3)],
    walls: [
      wall('n', -0.06, -0.06, 3.06, -0.06),
      wall('w', -0.06, 3.06, -0.06, -0.06),
      wall('mid', -0.06, 1.5, 3.06, 1.5),
    ],
    openings: [],
    items: [],
  };
  const plan = { ...base, bearing: 156 };
  assert.deepEqual(outwardFacing(plan, 'n', 0.5), { deg: 156, label: 'SSE 156' }); // plan up
  assert.deepEqual(outwardFacing(plan, 'w', 0.5), { deg: 66, label: 'ENE 66' }); // plan left = bearing - 90, whichever way the wall is drawn
  assert.deepEqual(outwardFacing(base, 'n', 0.5), { deg: 0, label: 'N 0' });
  assert.equal(outwardFacing(plan, 'mid', 0.5), null); // inside on both sides
  assert.equal(outwardFacing({ ...plan, rooms: [] }, 'n', 0.5), null); // neither side is a room
  assert.equal(outwardFacing(plan, 'nope', 0.5), null);
});

test('wallSides names the room on each side of a wall in walking order', () => {
  const plan: Plan = {
    rooms: [room('North', 0, -3, 4, 3), room('South', 0, 0.12, 4, 3)],
    walls: [wall('w', 0, 0.06, 4, 0.06)],
    openings: [],
    items: [],
  };
  const s = wallSides(plan, 'w', 0.5);
  assert.equal(s.left?.id, 'North'); // west-to-east: left is smaller y
  assert.equal(s.right?.id, 'South');
  assert.deepEqual(wallSides(plan, 'nope', 0.5), { left: null, right: null });
});

test('resizeWall never mutates the input plan and ignores a zero length wall', () => {
  const plan = twoRooms();
  const before = structuredClone(plan);
  resizeWall(plan, 'As', 5);
  assert.deepEqual(plan, before);
  const dot: Plan = { ...plan, walls: [wall('z', 1, 1, 1, 1)] };
  assert.equal(resizeWall(dot, 'z', 2), dot);
  assert.equal(resizeWall(plan, 'nope', 2), plan);
});

test('wallSides picks the smallest room when several cover a side, and outwardFacing ignores a zero length wall', () => {
  const plan: Plan = {
    rooms: [room('Big', 0, -3, 4, 6), room('Small', 0, 0.12, 4, 3)],
    walls: [wall('w', 0, 0.06, 4, 0.06), wall('z', 1, 1, 1, 1)],
    openings: [],
    items: [],
  };
  const s = wallSides(plan, 'w', 0.5);
  assert.equal(s.left?.id, 'Big');
  assert.equal(s.right?.id, 'Small');
  assert.deepEqual(wallSides(plan, 'z', 0.5), { left: null, right: null });
  assert.equal(outwardFacing(plan, 'z', 0.5), null);
});
