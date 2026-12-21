import { expect, test } from 'vitest';
import {
  goalsOf,
  MAX_PEOPLE,
  overridesOf,
  peopleOf,
  personRefsOf,
  registryOf,
  unitSystemOf,
} from '@/features/lovelace/domain/lovelace-health-config.utils';

// Synthetic ids and names only: no health value is read or written here.

test('people: entity first, then the list (ids or rows), no repeats, bad ids dropped, capped', () => {
  expect(
    peopleOf({
      entity: 'person.a',
      entities: ['person.b', { entity: 'person.a' }, 'nope', { entity: 'person.c' }],
    }),
  ).toEqual(['person.a', 'person.b', 'person.c']);
  expect(peopleOf({})).toEqual([]);
  const many = Array.from({ length: 20 }, (_, i) => `person.p${i}`);
  expect(peopleOf({ entities: many })).toHaveLength(MAX_PEOPLE);
});

test('a person is named from the friendly name, else from the object id in words', () => {
  const states = {
    'person.anna': {
      entity_id: 'person.anna',
      state: 'home',
      attributes: { friendly_name: 'Anna K' },
    },
  };
  expect(personRefsOf(states, ['person.anna', 'person.mark_two'])).toEqual([
    { entity: 'person.anna', name: 'Anna K' },
    { entity: 'person.mark_two', name: 'Mark two' },
  ]);
});

test('manual sensor choices: default person is the first, ignore means null, bad rows are dropped', () => {
  const people = ['person.a', 'person.b'];
  expect(
    overridesOf(
      {
        overrides: [
          { metric: 'weight', entity: 'sensor.scale_weight' },
          { person: 'person.b', metric: 'heart_rate', entity: 'sensor.b_hr' },
          { person: 'person.b', metric: 'sleep', ignore: true },
          { metric: 'not_a_metric', entity: 'sensor.x' },
          { metric: 'steps', entity: 'bad id' },
          { metric: 'steps' },
          'text',
        ],
      },
      people,
    ),
  ).toEqual({
    'person.a': { weight: 'sensor.scale_weight' },
    'person.b': { heart_rate: 'sensor.b_hr', sleep: null },
  });
  expect(overridesOf({ overrides: [{ metric: 'weight', entity: 'sensor.w' }] }, [])).toEqual({});
});

test('goals: finite numbers of at least 1 for known metrics', () => {
  expect(
    goalsOf({
      goals: [
        { metric: 'steps', value: 10000 },
        { metric: 'floors', value: '12' },
        { metric: 'water', value: 0 },
        { metric: 'steps_x', value: 5 },
        { metric: 'sleep', value: 'many' },
      ],
    }),
  ).toEqual({ steps: 10000, floors: 12 });
});

test('units: auto follows the length unit of Home Assistant, the card can force one', () => {
  expect(unitSystemOf('auto', 'km')).toBe('metric');
  expect(unitSystemOf(undefined, 'mi')).toBe('imperial');
  expect(unitSystemOf('metric', 'mi')).toBe('metric');
  expect(unitSystemOf('imperial', undefined)).toBe('imperial');
});

test('the registry is built from hass.devices and hass.entities, and is absent without them', () => {
  expect(registryOf({ states: {} } as never)).toBeUndefined();
  const reg = registryOf({
    states: {},
    entities: {
      'sensor.a': { entity_id: 'sensor.a', device_id: 'd1' },
      'sensor.b': { entity_id: 'sensor.b' },
    },
    devices: { d1: { id: 'd1', name: 'Phone', name_by_user: 'Anna phone' } },
  } as never);
  expect(reg).toEqual({
    devices: [{ id: 'd1', name: 'Anna phone' }],
    entities: [
      { id: 'sensor.a', deviceId: 'd1' },
      { id: 'sensor.b', deviceId: null },
    ],
  });
});
