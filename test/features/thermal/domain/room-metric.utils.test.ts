import { describe, expect, it } from 'vitest';
import {
  roomSegments,
  roomValues,
  sumSegments,
  type MetricQuery,
  type SeriesMap,
} from '@/features/thermal/domain/room-metric.utils';
import { HOUR_MS, type Seg } from '@/features/thermal/domain/series-math.utils';
import { DEFAULT_COMFORT } from '@/features/thermal/domain/thermal.model';
import type { RoomPicks } from '@/features/thermal/domain/room-sensors.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Series } from '@/features/live/domain/stats.utils';

const H = HOUR_MS;
const sensor = (id: string, state: string, cls: string, unit?: string): HAState => ({
  entity_id: id,
  state,
  attributes: { device_class: cls, unit_of_measurement: unit },
});
const states = (...s: HAState[]): Record<string, HAState> =>
  Object.fromEntries(s.map((x) => [x.entity_id, x]));
const num = (t: number[], v: number[]): Series => ({ kind: 'num', t, v });
const onOff = (...c: [number, string][]): Series => ({
  kind: 'state',
  changes: c.map(([t, s]) => ({ t, s })),
});
const picks = (metric: keyof RoomPicks, ...ids: string[]): Record<string, RoomPicks> => ({
  room: { [metric]: { ids, source: 'set' } },
});
const comfort = { ...DEFAULT_COMFORT };

describe('sumSegments', () => {
  it('adds lists where they overlap and keeps the part where only one has data', () => {
    const a: Seg[] = [{ t0: 0, t1: 10, v: 100 }];
    const b: Seg[] = [{ t0: 5, t1: 15, v: 50 }];
    expect(sumSegments([a, b])).toEqual([
      { t0: 0, t1: 5, v: 100 },
      { t0: 5, t1: 10, v: 150 },
      { t0: 10, t1: 15, v: 50 },
    ]);
  });

  it('leaves a stretch no list covers out', () => {
    const a: Seg[] = [{ t0: 0, t1: 5, v: 1 }];
    const b: Seg[] = [{ t0: 10, t1: 15, v: 2 }];
    expect(sumSegments([a, b])).toEqual([
      { t0: 0, t1: 5, v: 1 },
      { t0: 10, t1: 15, v: 2 },
    ]);
  });

  it('is empty without lists', () => {
    expect(sumSegments([])).toEqual([]);
    expect(sumSegments([[]])).toEqual([]);
  });
});

describe('roomSegments', () => {
  it('converts Fahrenheit temperature to Celsius', () => {
    const st = states(sensor('sensor.t', '0', 'temperature', '°F'));
    const segs = roomSegments(
      'temperature',
      ['sensor.t'],
      { 'sensor.t': num([0], [68]) },
      st,
      0,
      H,
    );
    expect(segs).toHaveLength(1);
    expect(segs[0].v).toBeCloseTo(20);
  });

  it('keeps Celsius as is and drops glitch values', () => {
    const st = states(sensor('sensor.t', '0', 'temperature', '°C'));
    const s = num([0, H], [21, 999]);
    const segs = roomSegments('temperature', ['sensor.t'], { 'sensor.t': s }, st, 0, 2 * H);
    expect(segs).toEqual([{ t0: 0, t1: H, v: 21 }]);
  });

  it('takes the first sensor that has data for a single value metric', () => {
    const st = states(
      sensor('sensor.a', '0', 'temperature'),
      sensor('sensor.b', '0', 'temperature'),
    );
    const segs = roomSegments(
      'temperature',
      ['sensor.a', 'sensor.b'],
      { 'sensor.b': num([0], [22]) },
      st,
      0,
      H,
    );
    expect(segs[0].v).toBe(22);
  });

  it('sums power over the sensors and turns kW into W', () => {
    const st = states(
      sensor('sensor.a', '0', 'power', 'W'),
      sensor('sensor.b', '0', 'power', 'kW'),
    );
    const series: SeriesMap = { 'sensor.a': num([0], [100]), 'sensor.b': num([0], [1.5]) };
    const segs = roomSegments('power', ['sensor.a', 'sensor.b'], series, st, 0, H / 2);
    expect(segs).toEqual([{ t0: 0, t1: H / 2, v: 1600 }]);
  });

  it('holds a power reading for one hour only', () => {
    const st = states(sensor('sensor.a', '0', 'power', 'W'));
    const segs = roomSegments('power', ['sensor.a'], { 'sensor.a': num([0], [100]) }, st, 0, 5 * H);
    expect(segs).toEqual([{ t0: 0, t1: H, v: 100 }]);
  });

  it('makes occupancy 100 while on and 0 around it, only where a sensor had data', () => {
    const series: SeriesMap = {
      'binary_sensor.m': onOff([0, 'off'], [2 * H, 'on'], [3 * H, 'off']),
    };
    expect(roomSegments('occupancy', ['binary_sensor.m'], series, {}, 0, 5 * H)).toEqual([
      { t0: 0, t1: 2 * H, v: 0 },
      { t0: 2 * H, t1: 3 * H, v: 100 },
      { t0: 3 * H, t1: 5 * H, v: 0 },
    ]);
  });

  it('has no occupancy segments when no sensor has a series', () => {
    expect(roomSegments('occupancy', ['binary_sensor.m'], {}, {}, 0, H)).toEqual([]);
    expect(roomSegments('occupancy', [], {}, {}, 0, H)).toEqual([]);
  });

  it('merges the on time of several occupancy sensors', () => {
    const series: SeriesMap = {
      'binary_sensor.a': onOff([0, 'on'], [H, 'off']),
      'binary_sensor.b': onOff([0, 'off'], [H / 2, 'on'], [2 * H, 'off']),
    };
    const segs = roomSegments(
      'occupancy',
      ['binary_sensor.a', 'binary_sensor.b'],
      series,
      {},
      0,
      2 * H,
    );
    expect(segs).toEqual([{ t0: 0, t1: 2 * H, v: 100 }]);
  });
});

describe('roomValues live', () => {
  const live = (metric: MetricQuery['metric'], st: Record<string, HAState>, ...ids: string[]) =>
    roomValues(picks(metric, ...ids), { metric, agg: 'mean', comfort }, {}, st).room;

  it('reads a temperature in Celsius, converting Fahrenheit', () => {
    expect(
      live('temperature', states(sensor('sensor.t', '21.5', 'temperature', '°C')), 'sensor.t'),
    ).toMatchObject({
      value: 21.5,
      coverage: 1,
      entities: ['sensor.t'],
    });
    const f = live(
      'temperature',
      states(sensor('sensor.t', '68', 'temperature', '°F')),
      'sensor.t',
    );
    expect(f.value).toBeCloseTo(20);
  });

  it('is null for unavailable and absurd readings', () => {
    expect(
      live(
        'temperature',
        states(sensor('sensor.t', 'unavailable', 'temperature', '°C')),
        'sensor.t',
      ).value,
    ).toBeNull();
    expect(
      live('humidity', states(sensor('sensor.h', '250', 'humidity', '%')), 'sensor.h').value,
    ).toBeNull();
    expect(live('co2', {}, 'sensor.missing').value).toBeNull();
  });

  it('reads occupancy as 100 when any sensor is on, 0 when all are off, null without a state', () => {
    const st = states(
      { entity_id: 'binary_sensor.a', state: 'off', attributes: {} },
      { entity_id: 'binary_sensor.b', state: 'on', attributes: {} },
    );
    expect(live('occupancy', st, 'binary_sensor.a', 'binary_sensor.b').value).toBe(100);
    expect(live('occupancy', st, 'binary_sensor.a').value).toBe(0);
    expect(
      live(
        'occupancy',
        states({ entity_id: 'binary_sensor.a', state: 'unavailable', attributes: {} }),
        'binary_sensor.a',
      ).value,
    ).toBeNull();
  });

  it('sums power in W with kW converted and ignores sensors without a number', () => {
    const st = states(
      sensor('sensor.a', '120', 'power', 'W'),
      sensor('sensor.b', '0.5', 'power', 'kW'),
      sensor('sensor.c', 'unknown', 'power', 'W'),
    );
    expect(live('power', st, 'sensor.a', 'sensor.b', 'sensor.c').value).toBe(620);
    expect(
      live('power', states(sensor('sensor.c', 'unknown', 'power', 'W')), 'sensor.c').value,
    ).toBeNull();
  });

  it('skips rooms that have no sensors for the metric', () => {
    const out = roomValues(
      { room: { humidity: { ids: ['sensor.h'], source: 'set' } } },
      { metric: 'temperature', agg: 'mean', comfort },
      {},
      {},
    );
    expect(out).toEqual({});
  });
});

describe('roomValues over a range', () => {
  const range = { from: 0, to: 4 * H };
  const st = states(sensor('sensor.t', '0', 'temperature', '°C'));
  const series: SeriesMap = {
    'sensor.t': num([0, H, 2 * H, 3 * H], [15, 21, 27, 21]),
  };
  const q = (agg: MetricQuery['agg']): MetricQuery => ({
    metric: 'temperature',
    agg,
    range,
    comfort,
  });
  const val = (agg: MetricQuery['agg']) =>
    roomValues(picks('temperature', 'sensor.t'), q(agg), series, st).room;

  it('aggregates mean, min and max', () => {
    expect(val('mean').value).toBeCloseTo(21);
    expect(val('min').value).toBe(15);
    expect(val('max').value).toBe(27);
    expect(val('mean').coverage).toBe(1);
    expect(val('mean').stats?.integral).toBeCloseTo(84);
  });

  it('gives the share of time above and below the comfort band as a percentage', () => {
    expect(val('above').value).toBeCloseTo(25);
    expect(val('below').value).toBeCloseTo(25);
  });

  it('reports partial coverage', () => {
    const half = roomValues(
      picks('temperature', 'sensor.t'),
      { ...q('mean'), range: { from: 0, to: 8 * H } },
      { 'sensor.t': num([0], [20]) },
      st,
    ).room;
    expect(half.coverage).toBeCloseTo(0.75);
  });

  it('is null with zero coverage when there is no data in the range', () => {
    const r = roomValues(picks('temperature', 'sensor.t'), q('mean'), {}, st).room;
    expect(r).toMatchObject({ value: null, coverage: 0 });
  });

  it('gives occupancy as the percent of the range the room was occupied', () => {
    const occ: SeriesMap = { 'binary_sensor.m': onOff([0, 'off'], [H, 'on'], [2 * H, 'off']) };
    const r = roomValues(
      picks('occupancy', 'binary_sensor.m'),
      { metric: 'occupancy', agg: 'mean', range, comfort },
      occ,
      {},
    ).room;
    expect(r.value).toBeCloseTo(25);
    const none = roomValues(
      picks('occupancy', 'binary_sensor.m'),
      { metric: 'occupancy', agg: 'mean', range, comfort },
      {},
      {},
    ).room;
    expect(none.value).toBeNull();
  });

  it('uses 0 for above and below on a metric without a band', () => {
    const r = roomValues(
      picks('light', 'sensor.l'),
      { metric: 'light', agg: 'above', range, comfort },
      { 'sensor.l': num([0], [300]) },
      states(sensor('sensor.l', '0', 'illuminance', 'lx')),
    ).room;
    expect(r.value).toBe(0);
  });
});
