import { describe, expect, it } from 'vitest';
import {
  climateOf,
  indoorRooms,
  outdoorNow,
  outdoorTempEntity,
  windowsOf,
} from '@/features/thermal/domain/room-links.utils';
import { bedroom, housePlan, placed, state, statesOf } from './thermal-house.fixture';
import { makeOpening, makeWall } from '@test/features/plans/domain/plan.fixture';

describe('climateOf', () => {
  const climate = (id: string) => state(id, 'heat');

  it('finds climate entities placed inside the room, once each', () => {
    const plan = housePlan({
      items: [
        placed('i1', 'climate.bed', 1, 1),
        placed('i2', 'climate.bed', 2, 2),
        placed('i3', 'climate.office', 4, 1),
        placed('i4', 'light.bed', 1, 2),
      ],
    });
    const st = statesOf(
      climate('climate.bed'),
      climate('climate.office'),
      state('light.bed', 'on'),
    );
    expect(climateOf(plan, st, bedroom)).toEqual(['climate.bed']);
  });

  it('falls back to the area when none is placed, and not without an area context', () => {
    const plan = housePlan();
    const st = statesOf(climate('climate.a'), climate('climate.b'));
    const ctx = {
      areas: [{ id: 'bedroom', name: 'Bedroom' }],
      entityArea: { 'climate.a': 'bedroom', 'climate.b': 'office' },
    };
    expect(climateOf(plan, st, bedroom, ctx)).toEqual(['climate.a']);
    expect(climateOf(plan, st, bedroom)).toEqual([]);
  });
});

describe('outdoorTempEntity', () => {
  it('prefers the house sensor', () => {
    const st = statesOf(
      state('sensor.outside_temperature', '5'),
      state('sensor.garden_outdoor', '6', { device_class: 'temperature' }),
      state('weather.home', 'sunny'),
    );
    expect(outdoorTempEntity(st)).toBe('sensor.outside_temperature');
  });

  it('then a temperature sensor named outdoor, outside or exterior', () => {
    const st = statesOf(
      state('sensor.indoor_t', '20', { device_class: 'temperature' }),
      state('sensor.terrace_outdoor_t', '6', { device_class: 'temperature' }),
      state('weather.home', 'sunny'),
    );
    expect(outdoorTempEntity(st)).toBe('sensor.terrace_outdoor_t');
    expect(
      outdoorTempEntity(
        statesOf(
          state('sensor.outdoor_humidity', '6', { device_class: 'humidity' }),
          state('weather.home', 'x'),
        ),
      ),
    ).toBe('weather.home|temperature');
  });

  it('then a weather entity through its temperature attribute, else undefined', () => {
    expect(outdoorTempEntity(statesOf(state('weather.home', 'sunny')))).toBe(
      'weather.home|temperature',
    );
    expect(
      outdoorTempEntity(statesOf(state('sensor.indoor_t', '20', { device_class: 'temperature' }))),
    ).toBeUndefined();
    expect(outdoorTempEntity({})).toBeUndefined();
  });
});

describe('outdoorNow', () => {
  it('reads a number from the sensor state, also a numeric string', () => {
    expect(outdoorNow(statesOf(state('sensor.outside_temperature', '7.5')))).toBe(7.5);
    expect(outdoorNow(statesOf(state('sensor.outside_temperature', '-3')))).toBe(-3);
  });

  it('converts Fahrenheit', () => {
    const c = outdoorNow(
      statesOf(state('sensor.outside_temperature', '50', { unit_of_measurement: '°F' })),
    );
    expect(c).toBeCloseTo(10);
  });

  it('reads a weather entity attribute, with its own unit', () => {
    expect(outdoorNow(statesOf(state('weather.home', 'sunny', { temperature: 12 })))).toBe(12);
    const f = outdoorNow(
      statesOf(state('weather.home', 'sunny', { temperature: 68, temperature_unit: '°F' })),
    );
    expect(f).toBeCloseTo(20);
  });

  it('is undefined for no entity, unavailable, blank or absurd values', () => {
    expect(outdoorNow({})).toBeUndefined();
    expect(
      outdoorNow(statesOf(state('sensor.outside_temperature', 'unavailable'))),
    ).toBeUndefined();
    expect(outdoorNow(statesOf(state('sensor.outside_temperature', ' ')))).toBeUndefined();
    expect(outdoorNow(statesOf(state('sensor.outside_temperature', '85')))).toBeUndefined();
    expect(outdoorNow(statesOf(state('sensor.outside_temperature', '-61')))).toBeUndefined();
    expect(outdoorNow(statesOf(state('weather.home', 'sunny')))).toBeUndefined();
  });
});

describe('windowsOf', () => {
  it('lists exterior openings with an entity for the room they serve', () => {
    const plan = housePlan({
      walls: [makeWall({ id: 'n', a: { x: 0, y: 0 }, b: { x: 6, y: 0 } })],
      openings: [
        makeOpening({
          id: 'w1',
          wallId: 'n',
          t: 0.25,
          type: 'window',
          entity: 'binary_sensor.bed_w',
        }),
        makeOpening({
          id: 'w2',
          wallId: 'n',
          t: 0.75,
          type: 'window',
          entity: 'binary_sensor.off_w',
        }),
        makeOpening({ id: 'w3', wallId: 'n', t: 0.1, type: 'window' }),
      ],
    });
    expect(windowsOf(plan, 'a').map((o) => o.entity)).toEqual(['binary_sensor.bed_w']);
    expect(windowsOf(plan, 'b').map((o) => o.entity)).toEqual(['binary_sensor.off_w']);
    expect(windowsOf(plan, 'zzz')).toEqual([]);
  });
});

describe('indoorRooms', () => {
  it('lists indoor rooms in plan order, without alcoves and outdoor floors', () => {
    expect(indoorRooms(housePlan())).toEqual([
      { id: 'a', name: 'Bedroom', level: expect.any(String) },
      { id: 'b', name: 'Office', level: expect.any(String) },
    ]);
  });

  it('is empty for a plan without rooms', () => {
    expect(indoorRooms(housePlan({ rooms: [] }))).toEqual([]);
  });
});
