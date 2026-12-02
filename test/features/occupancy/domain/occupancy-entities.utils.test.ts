import { test } from 'vitest';
import assert from 'node:assert/strict';
import { occupancyEntities } from '@/features/occupancy/domain/occupancy-entities.utils';
import { item, plan, room, st, states } from '@test/features/occupancy/occupancy.fixture';

test('a replay follows the people, their room sensors, the room sensors and the radar coordinates', () => {
  const s = states(
    st('person.anna', 'home'),
    st('sensor.anna_room', 'kitchen'),
    st('sensor.anna_battery_level', '80'),
    st('binary_sensor.kit_motion', 'off'),
    st('binary_sensor.liv_ld2450_presence', 'on'),
    st('sensor.liv_ld2450_target_1_x', '10'),
    st('sensor.liv_ld2450_target_1_y', '20'),
    st('sensor.unrelated', '1'),
  );
  const p = plan({
    rooms: [
      room('kit', 'Kitchen', 0, 0, 3, 3, {
        presenceEntities: ['binary_sensor.kit_motion', 'binary_sensor.gone'],
      }),
    ],
    items: [item('s', 'sn_presence_wall', 1, 1, { entity: 'binary_sensor.liv_ld2450_presence' })],
  });
  const ids = occupancyEntities(p, s, { people: {}, trackers: [] });
  assert.deepEqual(
    [...ids].sort(),
    [
      'binary_sensor.kit_motion',
      'binary_sensor.liv_ld2450_presence',
      'person.anna',
      'sensor.anna_room',
      'sensor.liv_ld2450_target_1_x',
      'sensor.liv_ld2450_target_1_y',
    ].sort(),
  );
  assert.equal(ids[0], 'person.anna', 'people first, so a cap keeps them');
});

test('a sensor the owner picked for a person replaces the guessed ones', () => {
  const s = states(
    st('person.anna', 'home'),
    st('sensor.anna_room', 'x'),
    st('sensor.hall_ble', 'y'),
  );
  const ids = occupancyEntities(plan(), s, {
    people: { 'person.anna': { enabled: true, where: 'auto', sensor: 'sensor.hall_ble' } },
    trackers: [],
  });
  assert.deepEqual(ids, ['person.anna', 'sensor.hall_ble']);
});
