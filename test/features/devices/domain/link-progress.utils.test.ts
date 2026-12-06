import { test } from 'vitest';
import assert from 'node:assert/strict';
import { linkProgress } from '@/features/devices/domain/link-progress.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

const room = (id: string, name: string): Room => ({
  id,
  name,
  x: 0,
  y: 0,
  w: 4,
  h: 4,
  floor: 'wood',
  color: '#fff',
});
const AREAS = [
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'office', name: 'Office' },
];
const st = (id: string): HAState => ({ entity_id: id, state: 'off', attributes: {} });
const statesOf = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, st(id)]));
const entityArea = {
  'light.o': 'office',
  'light.k2': 'kitchen',
  'light.k1': 'kitchen',
  'fan.x': null,
  'sensor.t': 'kitchen',
};
const link = (entity: string) => ({
  id: entity,
  kind: 'marker',
  x: 0,
  y: 0,
  rot: 0,
  w: 1,
  d: 1,
  h: 1,
  entity,
});
const plan = (entities: string[]): Plan => ({
  walls: [],
  openings: [],
  rooms: [room('r1', 'Kitchen'), room('r2', 'Office')],
  items: entities.map(link),
});
const states = statesOf(['light.o', 'light.k2', 'light.k1', 'fan.x', 'sensor.t']);

test('counts only placeable devices and orders the unlinked by room then id', () => {
  const p = linkProgress(plan([]), states, entityArea, AREAS);
  assert.equal(p.total, 4);
  assert.equal(p.linked, 0);
  assert.deepEqual(p.unlinked, ['light.k1', 'light.k2', 'light.o', 'fan.x']);
  assert.equal(p.next, 'light.k1');
  assert.equal(p.done, false);
});

test('linked devices leave the list; a device linked twice counts once', () => {
  const p = linkProgress(plan(['light.k1', 'light.k1']), states, entityArea, AREAS);
  assert.equal(p.linked, 1);
  assert.deepEqual(p.unlinked, ['light.k2', 'light.o', 'fan.x']);
  assert.equal(p.next, 'light.k2');
});

test('done when every placeable device is linked', () => {
  const p = linkProgress(
    plan(['light.k1', 'light.k2', 'light.o', 'fan.x']),
    states,
    entityArea,
    AREAS,
  );
  assert.deepEqual(
    { total: p.total, linked: p.linked, next: p.next, done: p.done },
    { total: 4, linked: 4, next: null, done: true },
  );
});

test('no states means total 0 and not done', () => {
  const p = linkProgress(plan([]), {}, entityArea, AREAS);
  assert.deepEqual(p, { total: 0, linked: 0, unlinked: [], next: null, done: false });
});
