import { expect, test } from 'vitest';
import type { AreaGroups } from '@/features/lovelace/domain/lovelace-home-area.utils';
import { moodOf, planRoom, roomReading } from '@/features/lovelace/domain/lovelace-home-room.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const area: AreaGroups = {
  lights: ['light.a', 'light.b'],
  temperature: ['sensor.t'],
  humidity: [],
  presence: ['binary_sensor.m'],
  scenes: ['scene.s'],
  climates: ['climate.c'],
};

test('what the config names wins, the area fills the rest', () => {
  const plan = planRoom(
    {
      lights: ['light.x'],
      temperature: 'sensor.mine',
      entities: [{ entity: 'switch.fan', name: 'Fan' }],
    },
    area,
  );
  expect(plan.lights.map((r) => r.entity)).toEqual(['light.x']);
  expect(plan.temperature).toEqual(['sensor.mine']);
  expect(plan.presence).toEqual(['binary_sensor.m']);
  expect(plan.scenes.map((r) => r.entity)).toEqual(['scene.s']);
  expect(plan.entities).toEqual([{ entity: 'switch.fan', name: 'Fan' }]);
  expect(plan.climates).toEqual(['climate.c']);
});

test('no config and no area give an empty room', () => {
  const none: AreaGroups = {
    lights: [],
    temperature: [],
    humidity: [],
    presence: [],
    scenes: [],
    climates: [],
  };
  const plan = planRoom({}, none);
  expect(plan.lights).toEqual([]);
  expect(plan.entities).toEqual([]);
  expect(plan.temperature).toEqual([]);
});

test('bad values in the config are ignored and the area is used', () => {
  const plan = planRoom({ lights: 'not an entity', temperature: 12, scenes: [null, 4] }, area);
  expect(plan.lights.map((r) => r.entity)).toEqual(['light.a', 'light.b']);
  expect(plan.temperature).toEqual(['sensor.t']);
  expect(plan.scenes.map((r) => r.entity)).toEqual(['scene.s']);
});

test('a reading comes from a sensor, else from a thermostat', () => {
  const states = statesOf(
    ent('sensor.t', '21.5', { unit_of_measurement: '°C' }),
    ent('sensor.dead', 'unavailable'),
    ent('climate.c', 'heat', { current_temperature: 19, current_humidity: 40 }),
  );
  expect(roomReading(['sensor.dead', 'sensor.t'], [], states, 'temperature')).toEqual({
    id: 'sensor.t',
    value: 21.5,
    unit: '°C',
  });
  expect(roomReading([], ['climate.c'], states, 'temperature')).toEqual({
    id: 'climate.c',
    value: 19,
    unit: '°C',
  });
  expect(roomReading([], ['climate.c'], states, 'humidity')).toEqual({
    id: 'climate.c',
    value: 40,
    unit: '%',
  });
  expect(roomReading(['sensor.dead'], [], states, 'humidity')).toBeNull();
});

test('mood follows the lit lights, then the temperature in any unit', () => {
  const states = statesOf(
    ent('light.a', 'on', { rgb_color: [255, 0, 0], brightness: 255 }),
    ent('light.b', 'off'),
  );
  const lit = moodOf(['light.a', 'light.b'], states, null);
  expect(lit.kind).toBe('lit');
  expect(lit.rgb).toEqual([255, 0, 0]);
  expect(moodOf(['light.b'], states, { id: 's', value: 82, unit: '°F' }).kind).toBe('warm');
  expect(moodOf(['light.b'], states, { id: 's', value: 10, unit: '°C' }).kind).toBe('cool');
  expect(moodOf([], states, null).kind).toBe('idle');
});
