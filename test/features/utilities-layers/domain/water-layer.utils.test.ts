import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { UtilityLine } from '@/features/utilities/domain/utilities.utils';
import {
  drillDown,
  isFixture,
  leakRows,
  leakTarget,
  pipeLengths,
  servedBy,
  valveRows,
} from '@/features/utilities-layers/domain/water-layer.utils';
import { flat, item, state } from '@test/features/utilities-layers/infra.fixture';

const pipe = (id: string, pts: [number, number][]): UtilityLine => ({
  id,
  kind: 'cold',
  pts: pts.map(([x, y]) => ({ x, y })),
});
// a main along y = 3 with a kitchen branch up at x = 2 (valve on it) and a lounge branch at x = 8
const UTIL = [
  pipe('main', [
    [0, 3],
    [10, 3],
  ]),
  pipe('kit', [
    [2, 3],
    [2, 1],
  ]),
  pipe('lou', [
    [8, 3],
    [8, 1],
  ]),
];
const MAIN = item('vm', 'ut_water_main', 0.5, 3, { entity: 'valve.main' });
const ZONE = item('vz', 'ut_zone_valve', 2, 2, { entity: 'switch.kitchen_water' });
const LEAK = item('leak', 'sn_leak', 2.3, 1.2, { entity: 'binary_sensor.kitchen_leak' });
const SINK = item('sink', 'kt_sink_unit', 2, 1.2);
const house = () => flat([MAIN, ZONE, LEAK, SINK], { utilities: UTIL });
const moisture = (s: string) =>
  state('binary_sensor.kitchen_leak', s, {
    device_class: 'moisture',
    friendly_name: 'Kitchen leak',
  });

test('valves are listed with their state and room, meters are not', () => {
  const p = flat([...house().items, item('meter', 'ut_water_usage', 1, 3)], { utilities: UTIL });
  const rows = valveRows(p, { 'valve.main': state('valve.main', 'closed') });
  assert.deepEqual(
    rows.map((r) => [r.itemId, r.state, r.room]),
    [
      ['vm', 'closed', 'Kitchen'],
      ['vz', 'unknown', 'Kitchen'], // a switch we know nothing about is unknown, not closed
    ],
  );
});

test('leak sensors: wet, dry and unknown are kept apart', () => {
  const p = house();
  assert.equal(leakRows(p, { 'binary_sensor.kitchen_leak': moisture('on') })[0].wet, 'wet');
  assert.equal(leakRows(p, { 'binary_sensor.kitchen_leak': moisture('off') })[0].wet, 'dry');
  assert.equal(
    leakRows(p, { 'binary_sensor.kitchen_leak': moisture('unavailable') })[0].wet,
    'unknown',
  );
  assert.deepEqual(leakRows(p, {}), []); // no state, nothing to show
  const smoke = state('binary_sensor.kitchen_leak', 'on', { device_class: 'smoke' });
  assert.deepEqual(leakRows(p, { 'binary_sensor.kitchen_leak': smoke }), []);
});

test('the drill-down names the valve nearest the leak and the pipe pieces to light up', () => {
  const p = house();
  const row = { itemId: 'leak', entity: 'binary_sensor.kitchen_leak' };
  const s = drillDown(p, { 'binary_sensor.kitchen_leak': moisture('on') }, row);
  assert.equal(s?.close[0].itemId, 'vz'); // the zone valve, not the main
  assert.ok(s!.trace.pieces.length > 0);
  assert.deepEqual(leakTarget(row), {
    medium: 'water',
    alert: 'leak',
    itemId: 'leak',
    entity: 'binary_sensor.kitchen_leak',
  });
  assert.equal(drillDown(flat([LEAK]), {}, row), null); // no pipes drawn: nothing to offer
});

test('which fixtures a valve stops, and the ones no pipe reaches', () => {
  const lonely = item('wc', 'bt_wc', 9, 12);
  const p = { ...house(), items: [...house().items, lonely] };
  const { served, unserved } = servedBy(p, {});
  assert.equal(served.length, 1);
  assert.equal(served[0].valve, 'vz');
  assert.deepEqual(unserved.length, 1);
  assert.equal(isFixture('kt_sink_unit'), true);
  assert.equal(isFixture('it_bath_cup_white'), false);
  assert.equal(isFixture('lv_fuse_box'), false);
});

test('pipe length per kind', () => {
  assert.deepEqual(pipeLengths(house()), [{ kind: 'cold', metres: 14 }]);
  assert.deepEqual(pipeLengths(flat()), []);
});
