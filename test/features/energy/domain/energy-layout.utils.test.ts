import { test } from 'vitest';
import assert from 'node:assert/strict';
import { arcPoints, energyLayout, evCar } from '@/features/energy/domain/energy-layout.utils';
import type { Item, Plan, Room } from '@/features/plans/domain/plan.model';

const room = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra: Partial<Room> = {},
): Room => ({ id, name: id, x, y, w, h, color: '#fff', floor: 'wood', ...extra });
const item = (id: string, kind: string, x: number, y: number, extra: Partial<Item> = {}): Item => ({
  id,
  kind,
  x,
  y,
  rot: 0,
  w: 1,
  d: 1,
  h: 1,
  ...extra,
});
const plan = (rooms: Room[], items: Item[] = [], extra: Partial<Plan> = {}): Plan => ({
  walls: [],
  openings: [],
  rooms,
  items,
  ...extra,
});

test('layout puts the hub in the middle, sources outside on four sides, one anchor per top-level room', () => {
  const l = energyLayout(
    plan([
      room('a', 0, 0, 6, 4),
      room('alcove', 6, 0, 2, 2, { parent: 'a' }),
      room('b', 0, 4, 8, 4),
    ]),
  );
  assert.ok(l);
  assert.deepEqual([l.hub[0], l.hub[2]], [4, 4]);
  assert.deepEqual(
    l.rooms.map((r) => r.id),
    ['a', 'b'],
  );
  assert.ok(l.sources.solar && l.sources.solar[2] < 0, 'solar north of the building (plan up)');
  assert.ok(l.sources.grid && l.sources.grid[2] > 8, 'grid south');
  assert.ok(l.sources.battery && l.sources.battery[0] > 8, 'battery east');
  assert.ok(l.sources.ev && l.sources.ev[0] < 0, 'charger west');
  assert.equal(energyLayout(plan([])), null);
});

test('layout follows the compass bearing: north is where it really is on the plan', () => {
  const l = energyLayout(plan([room('a', 0, 0, 10, 10)], [], { bearing: 90 })); // plan up points east, so north is plan left
  assert.ok(l?.sources.solar && l.sources.solar[0] < 0 && Math.abs(l.sources.solar[2] - 5) < 1e-9);
});

test('the charger goes to the linked car when there is one', () => {
  const p = plan(
    [room('a', 0, 0, 10, 10)],
    [
      item('c1', 'car_generic_hatchback', 12, 3),
      item('c2', 'car_other', 2, 2, { entity: 'device_tracker.tesla' }),
    ],
  );
  assert.equal(evCar(p)?.id, 'c2');
  const l = energyLayout(p);
  assert.deepEqual([l?.sources.ev?.[0], l?.sources.ev?.[2]], [2, 2]);
  assert.equal(
    evCar(plan([room('a', 0, 0, 1, 1)], [item('t', 'table', 0, 0, { entity: 'light.x' })])),
    undefined,
  );
});

test('an arc starts and ends on its points and bulges up', () => {
  const pts = arcPoints([0, 1, 0], [4, 1, 0], 8);
  assert.equal(pts.length, 9);
  assert.deepEqual(pts[0], [0, 1, 0]);
  assert.deepEqual(pts[8], [4, 1, 0]);
  assert.ok(pts[4][1] > 1);
});
