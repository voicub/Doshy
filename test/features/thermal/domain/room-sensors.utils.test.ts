import { describe, expect, it } from 'vitest';
import {
  entitiesOfMetric,
  fitsMetric,
  isHeat,
  roomPicks,
} from '@/features/thermal/domain/room-sensors.utils';
import { houseRooms, housePlan, placed, state, statesOf } from './thermal-house.fixture';

describe('fitsMetric', () => {
  it('is false for a missing entity', () => {
    expect(fitsMetric(undefined, 'temperature')).toBe(false);
  });

  it('matches climate sensors by device class, ignoring the value', () => {
    const t = state('sensor.t', 'unavailable', {
      device_class: 'temperature',
      unit_of_measurement: '°C',
    });
    expect(fitsMetric(t, 'temperature')).toBe(true);
    expect(fitsMetric(t, 'humidity')).toBe(false);
    expect(
      fitsMetric(
        state('sensor.c', '500', { device_class: 'carbon_dioxide', unit_of_measurement: 'ppm' }),
        'co2',
      ),
    ).toBe(true);
  });

  it('matches presence binary sensors for occupancy, not plain sensors or other classes', () => {
    for (const cls of ['occupancy', 'motion', 'presence'])
      expect(fitsMetric(state('binary_sensor.p', 'on', { device_class: cls }), 'occupancy')).toBe(
        true,
      );
    expect(fitsMetric(state('binary_sensor.d', 'on', { device_class: 'door' }), 'occupancy')).toBe(
      false,
    );
    expect(fitsMetric(state('sensor.p', 'on', { device_class: 'occupancy' }), 'occupancy')).toBe(
      false,
    );
  });

  it('matches power sensors in W or kW or no unit, not Wh and not device internals', () => {
    const p = (id: string, unit?: string) =>
      fitsMetric(state(id, '5', { device_class: 'power', unit_of_measurement: unit }), 'power');
    expect(p('sensor.plug', 'W')).toBe(true);
    expect(p('sensor.plug', 'kW')).toBe(true);
    expect(p('sensor.plug')).toBe(true);
    expect(p('sensor.plug', 'Wh')).toBe(false);
    expect(p('sensor.cpu_power', 'W')).toBe(false);
    expect(fitsMetric(state('binary_sensor.plug', '5', { device_class: 'power' }), 'power')).toBe(
      false,
    );
  });
});

describe('roomPicks', () => {
  const temp = (id: string) =>
    state(id, '21', { device_class: 'temperature', unit_of_measurement: '°C' });
  const motion = (id: string) => state(id, 'on', { device_class: 'motion' });
  const plug = (id: string) => state(id, '10', { device_class: 'power', unit_of_measurement: 'W' });

  it('skips outdoor rooms and folds alcoves into their parent', () => {
    const picks = roomPicks(housePlan(), {});
    expect(Object.keys(picks).sort()).toEqual(['a', 'b']);
  });

  it('prefers what is set on the room over placed sensors', () => {
    const plan = housePlan({
      rooms: houseRooms({ a: { tempEntity: 'sensor.set_t', sensors: { co2: 'sensor.set_co2' } } }),
      items: [placed('i1', 'sensor.placed_t', 1, 1)],
    });
    const picks = roomPicks(plan, statesOf(temp('sensor.placed_t'), temp('sensor.set_t')));
    expect(picks.a.temperature).toEqual({ ids: ['sensor.set_t'], source: 'set' });
    expect(picks.a.co2).toEqual({ ids: ['sensor.set_co2'], source: 'set' });
  });

  it('uses sensors placed inside the room (or its alcove) and one sensor for single metrics', () => {
    const plan = housePlan({
      items: [
        placed('i1', 'sensor.t1', 1, 1),
        placed('i2', 'sensor.t2', 2, 2),
        placed('i3', 'sensor.office_t', 4, 1),
        placed('i4', 'sensor.nook_t', 0.5, 4.5),
      ],
    });
    const picks = roomPicks(
      plan,
      statesOf(
        temp('sensor.t1'),
        temp('sensor.t2'),
        temp('sensor.office_t'),
        temp('sensor.nook_t'),
      ),
    );
    expect(picks.a.temperature).toEqual({ ids: ['sensor.t1'], source: 'placed' });
    expect(picks.b.temperature).toEqual({ ids: ['sensor.office_t'], source: 'placed' });
  });

  it('takes all presence and power sensors of a room', () => {
    const plan = housePlan({
      items: [
        placed('i1', 'binary_sensor.m1', 1, 1),
        placed('i2', 'binary_sensor.m2', 2, 2),
        placed('i3', 'sensor.p1', 1, 3),
        placed('i4', 'sensor.p2', 2, 3),
      ],
    });
    const picks = roomPicks(
      plan,
      statesOf(
        motion('binary_sensor.m1'),
        motion('binary_sensor.m2'),
        plug('sensor.p1'),
        plug('sensor.p2'),
      ),
    );
    expect(picks.a.occupancy?.ids).toEqual(['binary_sensor.m1', 'binary_sensor.m2']);
    expect(picks.a.power?.ids).toEqual(['sensor.p1', 'sensor.p2']);
    expect(picks.b.occupancy).toBeUndefined();
  });

  it('ignores a sensor whose entity has no state', () => {
    const plan = housePlan({ items: [placed('i1', 'sensor.gone', 1, 1)] });
    expect(roomPicks(plan, {}).a.temperature).toBeUndefined();
  });

  it('falls back to the Home Assistant area when nothing is set or placed', () => {
    const plan = housePlan();
    const ctx = {
      areas: [{ id: 'bedroom', name: 'Bedroom' }],
      entityArea: { 'sensor.area_t': 'bedroom', 'sensor.other': 'kitchen', 'sensor.nope': null },
    };
    const st = statesOf(temp('sensor.area_t'), temp('sensor.other'), temp('sensor.nope'));
    const picks = roomPicks(plan, st, ctx);
    expect(picks.a.temperature).toEqual({ ids: ['sensor.area_t'], source: 'area' });
    expect(picks.b.temperature).toBeUndefined();
  });

  it('prefers placed over area', () => {
    const plan = housePlan({ items: [placed('i1', 'sensor.p_t', 1, 1)] });
    const ctx = {
      areas: [{ id: 'bedroom', name: 'Bedroom' }],
      entityArea: { 'sensor.area_t': 'bedroom' },
    };
    const picks = roomPicks(plan, statesOf(temp('sensor.p_t'), temp('sensor.area_t')), ctx);
    expect(picks.a.temperature?.source).toBe('placed');
  });
});

describe('entitiesOfMetric and isHeat', () => {
  it('lists every entity of a metric once', () => {
    const picks = {
      a: { co2: { ids: ['sensor.x'], source: 'set' as const } },
      b: { co2: { ids: ['sensor.x', 'sensor.y'], source: 'placed' as const } },
      c: { temperature: { ids: ['sensor.z'], source: 'area' as const } },
    };
    expect(entitiesOfMetric(picks, 'co2')).toEqual(['sensor.x', 'sensor.y']);
    expect(entitiesOfMetric(picks, 'noise')).toEqual([]);
  });

  it('isHeat is false for occupancy and power only', () => {
    expect(isHeat('co2')).toBe(true);
    expect(isHeat('occupancy')).toBe(false);
    expect(isHeat('power')).toBe(false);
  });
});
