import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  fieldOf,
  inField,
  planTargets,
  readTargets,
  targetEntitiesOf,
  targetToPlan,
} from '@/features/occupancy/domain/occupancy-field.utils';
import { item, st, states } from '@test/features/occupancy/occupancy.fixture';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

test('a target straight ahead lands in front of the sensor, whichever way the sensor is turned', () => {
  const f = fieldOf(item('s', 'sn_presence_wall', 2, 2));
  const south = targetToPlan({ x: 2, y: 2, rot: 0 }, f, 0, 3); // rot 0 faces plan +y
  near(south.x, 2);
  near(south.y, 5);
  const east = targetToPlan({ x: 2, y: 2, rot: 270 }, f, 0, 3);
  near(east.x, 5);
  near(east.y, 2);
});

test('the sensor right hand is the viewer right hand, and flip mirrors it', () => {
  const f = fieldOf(item('s', 'sn_presence_wall', 0, 0));
  const right = targetToPlan({ x: 0, y: 0, rot: 0 }, f, 1, 0); // facing +y (down the plan): the right hand is plan -x
  near(right.x, -1);
  const mirrored = targetToPlan({ x: 0, y: 0, rot: 0 }, { ...f, flip: true }, 1, 0);
  near(mirrored.x, 1);
});

test('targets outside the cone or the range are ghosts and are dropped', () => {
  const f = fieldOf(item('s', 'sn_presence_wall', 0, 0), 'm'); // 120 degrees, 6 m
  assert.equal(inField(f, 0, 5), true);
  assert.equal(inField(f, 0, 7), false);
  assert.equal(inField(f, 5, 0.5), false, 'almost sideways is outside 60 degrees each way');
  assert.equal(
    inField(fieldOf(item('c', 'sn_ceiling_presence', 0, 0)), -2, -2),
    true,
    'a ceiling sensor sees all round',
  );
});

test('ESPHome style coordinate sensors are found by the device name and read in the unit they say', () => {
  const s = states(
    st('binary_sensor.office_ld2450_presence', 'on'),
    st('sensor.office_ld2450_target_1_x', '500', '', { unit_of_measurement: 'mm' }),
    st('sensor.office_ld2450_target_1_y', '2000', '', { unit_of_measurement: 'mm' }),
    st('sensor.office_ld2450_target_2_x', '0'),
    st('sensor.office_ld2450_target_2_y', '0'),
    st('sensor.other_target_1_x', '9000'),
  );
  const r = readTargets(s, 'binary_sensor.office_ld2450_presence');
  assert.deepEqual(r?.points, [{ x: 500, y: 2000 }], 'a (0, 0) target means nobody');
  assert.equal(r?.unit, 'mm');
  assert.deepEqual(targetEntitiesOf(s, 'binary_sensor.office_ld2450_presence').sort(), [
    'sensor.office_ld2450_target_1_x',
    'sensor.office_ld2450_target_1_y',
    'sensor.office_ld2450_target_2_x',
    'sensor.office_ld2450_target_2_y',
  ]);
  const it = item('s', 'sn_presence_wall', 2, 1);
  const plan = planTargets(it, s, 'binary_sensor.office_ld2450_presence');
  assert.equal(plan?.points.length, 1);
  near(plan?.points[0].y ?? 0, 3); // 2 m ahead of a sensor at y = 1
});

test('a targets attribute works too, an empty list means nobody, and a sensor with no positions reports none', () => {
  const s = states(
    st('binary_sensor.a', 'on', '', {
      targets: [
        { x: 1, y: 2 },
        { x: 0, y: 0 },
      ],
      target_count: 2,
    }),
    st('binary_sensor.b', 'on', '', { targets: [] }),
    st('binary_sensor.c', 'on'),
  );
  assert.deepEqual(readTargets(s, 'binary_sensor.a'), { points: [{ x: 1, y: 2 }], count: 2 });
  assert.deepEqual(readTargets(s, 'binary_sensor.b')?.points, []);
  assert.equal(readTargets(s, 'binary_sensor.c'), null);
});
