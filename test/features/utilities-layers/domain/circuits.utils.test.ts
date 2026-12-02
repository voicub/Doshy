import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  addCircuit,
  assign,
  assignRegion,
  breakerFor,
  coverage,
  inRegion,
  itemsOn,
  patchCircuit,
  removeCircuit,
  unassign,
} from '@/features/utilities-layers/domain/circuits.utils';
import {
  circuitRows,
  loadOf,
  suggestCircuits,
  totalLoad,
  wattsOf,
} from '@/features/utilities-layers/domain/circuits-load.utils';
import { allPaths, runTo } from '@/features/utilities-layers/domain/circuits-route.utils';
import { LIMITS } from '@/features/utilities-layers/domain/infra.model';
import { flat, item, state } from '@test/features/utilities-layers/infra.fixture';

const BOX = item('box', 'lv_fuse_box', 0.2, 0.1, { h: 1.72 });
const S1 = item('s1', 'ut_socket', 1, 1);
const S2 = item('s2', 'ut_socket', 2, 1);
const LAMP = item('lamp', 'x_lamp', 7, 2, { entity: 'light.lounge' });
const base = () => flat([BOX, S1, S2, LAMP]);
const c = (id: string, name = id) => ({ id, name });

test('an item is on one circuit: assigning it elsewhere takes it off the first', () => {
  let p = addCircuit(addCircuit(base(), c('a')), c('b'));
  p = assign(p, 'a', { items: ['s1', 's2'] });
  p = assign(p, 'b', { items: ['s2'] });
  assert.deepEqual(p.infra?.circuits?.[0].items, ['s1']);
  assert.deepEqual(p.infra?.circuits?.[1].items, ['s2']);
  assert.equal(breakerFor(p, 's2')?.circuit.id, 'b');
});

test('which breaker feeds a socket: its own circuit first, else the circuit of its room', () => {
  let p = addCircuit(addCircuit(base(), c('kitchen')), c('lounge'));
  p = assign(p, 'kitchen', { rooms: ['kit'] });
  p = assign(p, 'lounge', { rooms: ['lou'], items: ['s1'] });
  assert.equal(breakerFor(p, 's2')?.via, 'room');
  assert.equal(breakerFor(p, 's2')?.circuit.id, 'kitchen');
  assert.equal(breakerFor(p, 's1')?.via, 'item');
  assert.equal(breakerFor(p, 's1')?.circuit.id, 'lounge');
  assert.deepEqual(
    itemsOn(p, 'lounge')
      .map((i) => i.id)
      .sort(),
    ['lamp', 's1'],
  );
  assert.equal(breakerFor(p, 'nope'), undefined);
});

test('a drawn region assigns the items and rooms whose centre is inside, never the fuse box', () => {
  const p = addCircuit(base(), c('a'));
  const r = inRegion(p, 'L0', { x0: 0, y0: 0, x1: 3, y1: 2 });
  assert.deepEqual([...r.items].sort(), ['s1', 's2']);
  assert.deepEqual(r.rooms, ['kit']); // the kitchen's centre (2.5, 2) is inside
  const done = assignRegion(p, 'a', 'L0', { x0: 3, y0: 0, x1: 0, y1: 2 }); // corners in any order
  assert.deepEqual([...(done.infra?.circuits?.[0].items ?? [])].sort(), ['s1', 's2']);
});

test('unassign, remove and patch', () => {
  let p = assign(addCircuit(base(), c('a')), 'a', { items: ['s1'], rooms: ['kit'] });
  p = unassign(p, { items: ['s1'] });
  assert.equal(p.infra?.circuits?.[0].items, undefined);
  p = patchCircuit(p, 'a', { name: 'Sockets', amps: 20, entity: 'sensor.ch1_power' });
  assert.deepEqual(
    [p.infra?.circuits?.[0].name, p.infra?.circuits?.[0].amps, p.infra?.circuits?.[0].entity],
    ['Sockets', 20, 'sensor.ch1_power'],
  );
  p = patchCircuit(p, 'a', { entity: '' });
  assert.equal(p.infra?.circuits?.[0].entity, undefined);
  p = removeCircuit(p, 'a');
  assert.equal(p.infra, undefined);
});

test('invalid circuits, repeated ids and a full list leave the plan as it was', () => {
  const p = addCircuit(base(), c('a'));
  assert.equal(addCircuit(p, c('a')), p);
  assert.equal(addCircuit(p, { id: 'bad id!', name: 'x' }), p);
  let big = base();
  for (let i = 0; i < LIMITS.circuits; i++) big = addCircuit(big, c(`c${i}`));
  assert.equal(addCircuit(big, c('extra')), big);
  assert.equal(assign(base(), 'missing', { items: ['s1'] }).infra, undefined);
});

test('deleted items and rooms are ignored without a clean-up pass', () => {
  const p = assign(addCircuit(base(), c('a')), 'a', { items: ['s1', 'gone'], rooms: ['gone'] });
  assert.deepEqual(
    itemsOn(p, 'a').map((i) => i.id),
    ['s1'],
  );
});

test('coverage counts powered pieces that have a breaker', () => {
  const p = assign(addCircuit(base(), c('a')), 'a', { items: ['s1'] });
  const cov = coverage(p);
  assert.equal(cov.powered, 3); // two sockets and the linked lamp
  assert.equal(cov.covered, 1);
  assert.deepEqual(cov.missing.map((i) => i.id).sort(), ['lamp', 's2']);
});

test('load: watts from a W or kW sensor, share of the breaker, status', () => {
  const p = addCircuit(base(), { id: 'a', name: 'A', amps: 10, entity: 'sensor.a' }); // 2300 W
  const circuit = p.infra!.circuits![0];
  const at = (v: string, unit = 'W') =>
    loadOf(circuit, { 'sensor.a': state('sensor.a', v, { unit_of_measurement: unit }) });
  assert.equal(at('500').status, 'ok');
  assert.equal(at('1.9', 'kW').status, 'high'); // 1900 of 2300
  assert.equal(at('2500').status, 'over');
  assert.equal(at('unavailable').status, 'unknown');
  assert.equal(at('120', 'V').status, 'unknown'); // not a power unit
  assert.equal(loadOf(circuit, {}).status, 'unknown');
  assert.equal(wattsOf(undefined), undefined);
});

test('the total only counts measured circuits and says how many are not', () => {
  let p = addCircuit(base(), { id: 'a', name: 'A', entity: 'sensor.a' });
  p = addCircuit(p, c('b'));
  const rows = circuitRows(p, {
    'sensor.a': state('sensor.a', '300', { unit_of_measurement: 'W' }),
  });
  assert.deepEqual(totalLoad(rows), { watts: 300, measured: 1, unmeasured: 1 });
});

test('breaker-looking power sensors are suggested once, not the ones already on a circuit', () => {
  const states = {
    'sensor.vue_circuit_3_power': state('sensor.vue_circuit_3_power', '120', {
      unit_of_measurement: 'W',
      friendly_name: 'Circuit 3 Power',
    }),
    'sensor.kettle_power': state('sensor.kettle_power', '0', {
      unit_of_measurement: 'W',
      friendly_name: 'Kettle power',
    }),
    'sensor.vue_breaker_1': state('sensor.vue_breaker_1', '40', {
      unit_of_measurement: 'W',
      friendly_name: 'Breaker 1',
    }),
    'sensor.vue_temp_channel': state('sensor.vue_temp_channel', '20', {
      unit_of_measurement: '°C',
      friendly_name: 'Channel temperature',
    }),
  };
  const used = addCircuit(base(), { id: 'a', name: 'A', entity: 'sensor.vue_breaker_1' });
  const out = suggestCircuits(used, states);
  assert.deepEqual(
    out.map((s) => s.entity),
    ['sensor.vue_circuit_3_power'],
  );
  assert.equal(out[0].name, 'Circuit 3');
});

test('runs go up, along the ceiling and down; the panel on another level starts from its own floor', () => {
  const pts = runTo({ x: 0, y: 0, z: 1.5 }, { x: 3, y: 2, z: 0.3 }, 2.5);
  assert.deepEqual(
    pts.map((q) => [q.x, q.y, q.z]),
    [
      [0, 0, 1.5],
      [0, 0, 2.5],
      [3, 0, 2.5],
      [3, 2, 2.5],
      [3, 2, 0.3],
    ],
  );
  const straight = runTo({ x: 1, y: 1, z: 1 }, { x: 1, y: 1, z: 0.3 }, 2.5);
  assert.equal(straight.length, 3); // no zero-length legs
  let p = assign(addCircuit(base(), c('a')), 'a', { items: ['s1'], rooms: ['lou'] });
  const paths = allPaths(p);
  assert.deepEqual(paths.map((q) => q.kind).sort(), ['item', 'room']);
  assert.ok(paths.every((q) => q.length > 0 && q.pts[0].x === 0.2));
  p = { ...p, items: p.items.filter((i) => i.id !== 'box') };
  assert.deepEqual(allPaths(p), []); // no consumer unit: nothing to start from
});
