import { expect, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  activeLevelId,
  elevationOf,
  findLevel,
  firstLevelId,
  floorY,
  groundable,
  groundedWall,
  levelIdOf,
  levelsOf,
  newLevelId,
  nextElevation,
  onLevel,
  outsideRooms,
  sortedLevels,
} from '@/features/plans/domain/levels.utils';
import { withDefaultLevels } from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { starterPlan } from '@/features/plans/domain/starter-plan.utils';
import type { Plan } from '@/features/plans/domain/plan.model';

const wall = (id: string, level?: string) => ({
  id,
  a: { x: 0, y: 0 },
  b: { x: 1, y: 0 },
  style: 'plaster' as const,
  ...(level ? { level } : {}),
});
const base: Plan = {
  walls: [wall('a'), wall('b', 'L1'), wall('c', 'missing')],
  openings: [],
  rooms: [],
  items: [],
};

test('a legacy plan has one ground level at elevation 0', () => {
  assert.equal(levelsOf(base).length, 1);
  assert.equal(elevationOf(base, undefined), 0);
});

test('entities without a level, or with an unknown one, live on the first level', () => {
  const p: Plan = {
    ...base,
    levels: [
      { id: 'L0', name: 'Ground floor', elevation: 1, height: 2.78 },
      { id: 'L1', name: 'First floor', elevation: 3.78, height: 2.78 },
    ],
  };
  assert.equal(levelIdOf(p, p.walls[0]), 'L0');
  assert.equal(levelIdOf(p, p.walls[2]), 'L0');
  assert.deepEqual(
    onLevel(p, 'L0').walls.map((w) => w.id),
    ['a', 'c'],
  );
  assert.deepEqual(
    onLevel(p, 'L1').walls.map((w) => w.id),
    ['b'],
  );
});

test('a raised ground floor keeps its elevation and a new level stacks above the top one', () => {
  const p: Plan = {
    ...base,
    levels: [
      { id: 'L1', name: 'First floor', elevation: 3.78, height: 2.78 },
      { id: 'L0', name: 'Ground floor', elevation: 1, height: 2.78 },
    ],
  };
  assert.equal(elevationOf(p, 'L0'), 1);
  assert.deepEqual(
    sortedLevels(p).map((l) => l.id),
    ['L0', 'L1'],
  );
  assert.equal(nextElevation(p), 3.78 + 2.78);
  assert.equal(newLevelId(p), 'L2');
});

test('a free-standing item outside a raised building stands on the ground, everything on the building keeps the level floor', () => {
  const plan = withDefaultLevels(starterPlan());
  const lv = plan.levels![0].elevation;
  assert.ok(lv > 0.5, "the owner's flat is raised");
  assert.equal(floorY(plan, { kind: 'x', x: 30, y: 30 }), 0, 'a car on the open ground');
  assert.equal(
    floorY(plan, { kind: 'x', x: 30, y: 30, elev: 0.8 }),
    lv,
    'lifted items stay in the building frame',
  );
  assert.equal(floorY(plan, { x: 30, y: 30 }), lv, 'walls, rooms and openings are never grounded');
  const offenders = plan.items.filter((it) => floorY(plan, it) !== lv);
  assert.deepEqual(
    offenders.map((i) => i.kind),
    [],
    'no piece of the starter flat drops to the ground',
  );
  const room = plan.rooms.find((r) => !r.parent)!;
  assert.equal(
    outsideRooms(plan, plan.levels![0].id, room.x + room.w / 2, room.y + room.h / 2),
    false,
  );
});

test('only unlifted items on the lowest level of a raised building can stand on the ground', () => {
  const plan = withDefaultLevels(starterPlan());
  const id = plan.levels![0].id;
  assert.equal(groundable(plan, id), true);
  assert.equal(groundable(plan, id, 0.3), false);
  assert.equal(
    groundable({ levels: [{ id: 'L0', name: 'G', elevation: 0, height: 2.78 }] }, 'L0'),
    false,
    'nothing to drop to on a ground-level floor',
  );
});

test('a garden fence stands on the ground of a raised building, unless it touches the building or the building is not raised', () => {
  const room = {
    id: 'r',
    name: 'Flat',
    x: 0,
    y: 0,
    w: 8,
    h: 6,
    color: '#fff',
    floor: 'wood' as const,
  };
  const fence = (a: [number, number], b: [number, number]) => ({
    id: 'f',
    a: { x: a[0], y: a[1] },
    b: { x: b[0], y: b[1] },
    style: 'fence_picket' as const,
  });
  const raised: Plan = {
    walls: [],
    openings: [],
    items: [],
    rooms: [room],
    levels: [{ id: 'L0', name: 'Ground floor', elevation: 1, height: 2.78 }],
  };
  assert.equal(
    groundedWall(raised, fence([-3, -3], [11, -3])),
    true,
    'a boundary fence far from the flat',
  );
  assert.equal(
    groundedWall(raised, fence([-3, 3], [11, 3])),
    false,
    'a fence running through the flat is part of its floor',
  );
  assert.equal(groundedWall(raised, fence([-3, -3], [4, 3])), false, 'one end inside the flat');
  assert.equal(
    groundedWall(
      { ...raised, levels: [{ id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 }] },
      fence([-3, -3], [11, -3]),
    ),
    false,
    'nothing to drop to when the floor is on the ground',
  );
});

const twoStoreys: Plan = {
  walls: [],
  openings: [],
  rooms: [],
  items: [],
  levels: [
    { id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 },
    { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
  ],
};

test('the active level is the stored one while it exists', () => {
  expect(activeLevelId({ plan: twoStoreys, activeLevel: 'L1' })).toBe('L1');
});

test('the active level falls back to the first level when the stored one is gone or unknown', () => {
  expect(activeLevelId({ plan: twoStoreys, activeLevel: 'L9' })).toBe('L0');
  expect(activeLevelId({ plan: twoStoreys, activeLevel: '' })).toBe('L0');
});

test('a plan with no levels has the implied ground level as its active level', () => {
  const legacy: Plan = { walls: [], openings: [], rooms: [], items: [] };
  expect(activeLevelId({ plan: legacy, activeLevel: 'L5' })).toBe('L0');
  expect(findLevel(legacy, undefined)).toMatchObject({ id: 'L0', elevation: 0 });
});

test('findLevel gives the level asked for, else the first', () => {
  expect(findLevel(twoStoreys, 'L1').name).toBe('Upstairs');
  expect(findLevel(twoStoreys, 'nope').name).toBe('Ground floor');
  expect(firstLevelId(twoStoreys)).toBe('L0');
});
