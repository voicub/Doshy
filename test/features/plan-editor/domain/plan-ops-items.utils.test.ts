import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  doorSwingBlockers,
  typedItemPatch,
} from '@/features/plan-editor/domain/plan-ops-items.utils';
import { wall } from '@test/features/plan-editor/domain/plan-ops.fixture';
import type { Item, Plan } from '@/features/plans/domain/plan.model';

test('typed item coordinates are pushed out of walls, free ones pass through', () => {
  const walls = [wall('w', -1, 0, 1, 0)]; // horizontal wall on y=0
  const sofa: Item = { id: 's', kind: 'sofa', x: 0, y: 2, rot: 0, w: 1, d: 1, h: 0.8 };
  const def = { h: 0.8 };
  const free = typedItemPatch(walls, sofa, def, { y: 1.5 });
  assert.deepEqual(free, { patch: { y: 1.5 }, moved: false });
  const hit = typedItemPatch(walls, sofa, def, { y: 0.1 });
  assert.equal(hit.moved, true);
  assert.ok((hit.patch.y ?? 0) >= 0.06 + 0.5 - 1e-6); // half wall + half depth
  assert.equal(hit.patch.x, 0);
  const rug = typedItemPatch(walls, { ...sofa, kind: 'rug', h: 0.02 }, { h: 0.02 }, { y: 0 });
  assert.equal(rug.moved, false); // flat items may lie across walls
});

test('typing a coordinate on the far side of a wall stops at the wall instead of jumping through it', () => {
  const walls = [wall('w', -3, 0, 3, 0)];
  const sofa: Item = { id: 's', kind: 'sofa', x: 0, y: 2, rot: 0, w: 1, d: 1, h: 0.8 };
  const out = typedItemPatch(walls, sofa, { h: 0.8 }, { y: -2 });
  assert.equal(out.moved, true);
  assert.ok(out.patch.y! > 0.5 && out.patch.y! < 0.7, `y=${out.patch.y}`);
});

test('a door swing is blocked by a floor item in its quarter disc only', () => {
  const w = wall('w', 0, 0, 4, 0);
  const door = {
    id: 'd',
    wallId: 'w',
    t: 0.5,
    width: 0.9,
    type: 'door' as const,
    sill: 0,
    height: 2.04,
  };
  const chair = (id: string, x: number, y: number): Item => ({
    id,
    kind: 'kt_dining_chair_dark',
    x,
    y,
    rot: 0,
    w: 0.45,
    d: 0.45,
    h: 0.86,
  });
  const plan: Plan = {
    rooms: [],
    walls: [w],
    openings: [door],
    items: [
      chair('hit', 1.9, -0.5),
      chair('south', 1.9, 0.5),
      chair('far', 1.9, -2),
      chair('beyond', 3.5, -0.5),
    ],
  };
  // hinge start (x 1.55), swing left (north): disc covers x 1.55..2.45, y -0.9..0
  assert.deepEqual(
    doorSwingBlockers(plan, door).map((i) => i.id),
    ['hit'],
  );
  // flipping the hinge to the other end mirrors the disc: x 1.55..2.45 still, the chair at 1.9 stays hit
  assert.deepEqual(
    doorSwingBlockers(plan, { ...door, swing: 'right' }).map((i) => i.id),
    ['south'],
  );
  // items above or below the leaf do not block; a rug (flat) never does
  const high: Plan = {
    ...plan,
    items: [
      { ...chair('up', 1.9, -0.5), elev: 2.2 },
      { ...chair('rug', 1.9, -0.5), kind: 'kt_rug_shag_black', h: 0.02 },
    ],
  };
  assert.deepEqual(doorSwingBlockers(high, door), []);
  assert.deepEqual(doorSwingBlockers({ ...plan, openings: [] }, { ...door, wallId: 'none' }), []);
});

test('typedItemPatch leaves its inputs alone and returns the patch unchanged for a free item', () => {
  const walls = [wall('w', -1, 0, 1, 0)];
  const sofa: Item = { id: 's', kind: 'sofa', x: 0, y: 2, rot: 0, w: 1, d: 1, h: 0.8 };
  const wallsBefore = structuredClone(walls);
  const sofaBefore = structuredClone(sofa);
  const patch = { rot: 90 };
  const out = typedItemPatch(walls, sofa, { h: 0.8 }, patch);
  assert.equal(out.moved, false);
  assert.equal(out.patch, patch);
  typedItemPatch(walls, sofa, { h: 0.8 }, { y: 0.1 });
  assert.deepEqual(walls, wallsBefore);
  assert.deepEqual(sofa, sofaBefore);
});

test('a sliding door has no swing to block and an unknown item kind never blocks', () => {
  const w = wall('w', 0, 0, 4, 0);
  const door = {
    id: 'd',
    wallId: 'w',
    t: 0.5,
    width: 0.9,
    type: 'door' as const,
    style: 'pocket' as const,
    sill: 0,
    height: 2.04,
  };
  const chair: Item = {
    id: 'c',
    kind: 'kt_dining_chair_dark',
    x: 1.9,
    y: -0.5,
    rot: 0,
    w: 0.45,
    d: 0.45,
    h: 0.86,
  };
  const plan: Plan = {
    rooms: [],
    walls: [w],
    openings: [door],
    items: [chair, { ...chair, id: 'ghost', kind: 'no_such_kind' }],
  };
  assert.deepEqual(doorSwingBlockers(plan, door), []);
  const hinged = { ...door, style: undefined };
  assert.deepEqual(
    doorSwingBlockers(plan, hinged).map((i) => i.id),
    ['c'],
  );
});
