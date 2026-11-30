import { expect, test } from 'vitest';
import {
  areaEntityIds,
  findArea,
  firstReading,
  groupEntities,
  presenceOf,
  roomMood,
  type AreaRegistries,
} from '@/features/lovelace/domain/lovelace-home-area.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const states = statesOf(
  ent('light.a', 'on'),
  ent('light.b', 'off'),
  ent('light.garden', 'on'),
  ent('sensor.t', '20.5', { device_class: 'temperature' }),
  ent('sensor.dead_t', 'unavailable', { device_class: 'temperature' }),
  ent('sensor.h', '45', { device_class: 'humidity' }),
  ent('binary_sensor.m', 'on', { device_class: 'motion' }),
  ent('binary_sensor.door', 'off', { device_class: 'door' }),
  ent('scene.movie', 'unknown'),
  ent('climate.c', 'heat'),
);
const reg: AreaRegistries = {
  states,
  areas: {
    living_room: { area_id: 'living_room', name: 'Living Room' },
    garden: { area_id: 'garden', name: 'Garden' },
  },
  entities: {
    'light.a': { entity_id: 'light.a', area_id: 'living_room' },
    'light.b': { entity_id: 'light.b', device_id: 'dev1' },
    'light.garden': { entity_id: 'light.garden', area_id: 'garden', device_id: 'dev1' },
    'sensor.t': { entity_id: 'sensor.t', device_id: 'dev1' },
    'sensor.ghost': { entity_id: 'sensor.ghost', area_id: 'living_room' },
  },
  devices: { dev1: { area_id: 'living_room' } },
};

test('an area is found by id, by name and by a loose spelling', () => {
  expect(findArea(reg, 'living_room')?.name).toBe('Living Room');
  expect(findArea(reg, 'Living Room')?.area_id).toBe('living_room');
  expect(findArea(reg, ' living-room ')?.area_id).toBe('living_room');
  expect(findArea(reg, 'cellar')).toBeUndefined();
  expect(findArea(reg, '')).toBeUndefined();
  expect(findArea({}, 'x')).toBeUndefined();
});

test('entities come from the entity area or the device area, an entity area wins, ghosts are dropped', () => {
  expect(areaEntityIds(reg, 'Living Room')).toEqual(['light.a', 'light.b', 'sensor.t']);
  expect(areaEntityIds(reg, 'garden')).toEqual(['light.garden']);
  expect(areaEntityIds(reg, 'nowhere')).toEqual([]);
  expect(areaEntityIds({ states }, 'garden')).toEqual([]);
});

test('entities are sorted into the groups a room shows', () => {
  const g = groupEntities(
    [
      'light.a',
      'sensor.t',
      'sensor.h',
      'binary_sensor.m',
      'binary_sensor.door',
      'scene.movie',
      'climate.c',
      'switch.none',
    ],
    states,
  );
  expect(g).toEqual({
    lights: ['light.a'],
    temperature: ['sensor.t'],
    humidity: ['sensor.h'],
    presence: ['binary_sensor.m'],
    scenes: ['scene.movie'],
    climates: ['climate.c'],
  });
});

test('the first working reading is used', () => {
  expect(firstReading(['sensor.dead_t', 'sensor.t'], states)).toEqual({
    id: 'sensor.t',
    value: 20.5,
  });
  expect(firstReading(['sensor.dead_t'], states)).toBeNull();
  expect(firstReading([], states)).toBeNull();
});

test('presence: any on is occupied, all off is clear, nothing working is unknown', () => {
  expect(presenceOf(['binary_sensor.m'], states)).toBe('occupied');
  expect(presenceOf(['binary_sensor.door'], states)).toBe('clear');
  expect(presenceOf([], states)).toBe('unknown');
  expect(presenceOf(['binary_sensor.missing'], states)).toBe('unknown');
});

test('mood: lit lights tint by colour and brightness, else temperature, else none', () => {
  const dim = roomMood([{ rgb: [255, 0, 0], level: 0.2 }], 20);
  const bright = roomMood(
    [
      { rgb: [255, 0, 0], level: 1 },
      { rgb: [0, 0, 255], level: 1 },
    ],
    20,
  );
  expect(dim.kind).toBe('lit');
  expect(bright.alpha).toBeGreaterThan(dim.alpha);
  expect(bright.rgb).toEqual([128, 0, 128]);
  expect(roomMood([], 28).kind).toBe('warm');
  expect(roomMood([], 12).kind).toBe('cool');
  expect(roomMood([], 21)).toMatchObject({ kind: 'idle', alpha: 0 });
  expect(roomMood([], null).alpha).toBe(0);
  expect(roomMood([], Number.NaN).alpha).toBe(0);
  expect(roomMood([{ rgb: [1, 2, 3], level: 5 }], null).alpha).toBeLessThanOrEqual(0.4);
});
