import { describe, expect, it } from 'vitest';
import type { EntityRows } from '@/features/time-machine/domain/series-shape.utils';
import {
  needsStatistics,
  parseStatisticUnits,
  parseStatistics,
  statisticsCommands,
  statisticsEnd,
} from '@/features/time-machine/domain/series-statistics.utils';

const NOW = Date.UTC(2026, 5, 10, 12);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FROM = NOW - 10 * DAY;
const rows = (...r: [number, string][]): EntityRows => ({
  rows: r.map(([t, s]) => ({ t, s, attrs: null })),
});

describe('needsStatistics', () => {
  const history = new Map<string, EntityRows>([
    ['sensor.full', rows([FROM, '1'])],
    ['sensor.late', rows([FROM, 'unavailable'], [FROM + 3 * DAY, '2'])],
    ['sensor.hour', rows([FROM + HOUR, '1'])],
    ['sensor.words', rows([FROM + 3 * DAY, 'on'])],
    ['sensor.bad', rows([FROM, 'unavailable'])],
  ]);
  const keys = [
    'sensor.full',
    'sensor.late',
    'sensor.hour',
    'sensor.words',
    'sensor.bad',
    'sensor.none',
    'light.a|brightness',
  ];

  it('asks the entities whose first usable row is more than an hour late, or that have no rows at all', () => {
    expect(needsStatistics(keys, history, FROM, NOW)).toEqual([
      'sensor.late',
      'sensor.bad',
      'sensor.none',
    ]);
  });

  it('asks nothing when the window starts within the last day', () => {
    expect(needsStatistics(keys, new Map(), NOW - 20 * HOUR, NOW)).toEqual([]);
  });
});

describe('statisticsEnd', () => {
  it('is the latest first row of the asked ids, `to` when one has no rows, never past `to`', () => {
    const h = new Map([
      ['sensor.a', rows([FROM + DAY, '1'])],
      ['sensor.b', rows([FROM + 3 * DAY, '1'])],
    ]);
    expect(statisticsEnd(['sensor.a', 'sensor.b'], h, NOW)).toBe(FROM + 3 * DAY);
    expect(statisticsEnd(['sensor.a', 'sensor.c'], h, NOW)).toBe(NOW);
    expect(statisticsEnd(['sensor.b'], h, FROM + DAY)).toBe(FROM + DAY);
  });
});

describe('statisticsCommands', () => {
  it('asks hourly mean, min, max and state, and the units', () => {
    const c = statisticsCommands(['sensor.a'], FROM, NOW);
    expect(c.during).toEqual({
      type: 'recorder/statistics_during_period',
      start_time: new Date(FROM).toISOString(),
      end_time: new Date(NOW).toISOString(),
      statistic_ids: ['sensor.a'],
      period: 'hour',
      types: ['mean', 'min', 'max', 'state'],
    });
    expect(c.metadata).toEqual({
      type: 'recorder/get_statistics_metadata',
      statistic_ids: ['sensor.a'],
    });
  });

  it('asks daily statistics for a window longer than 60 days', () => {
    expect(statisticsCommands(['sensor.a'], NOW - 61 * DAY, NOW).during.period).toBe('day');
    expect(statisticsCommands(['sensor.a'], NOW - 60 * DAY, NOW).during.period).toBe('hour');
  });
});

describe('parseStatistics', () => {
  it('reads times as ms numbers, ISO text and epoch seconds, and takes state when mean is null', () => {
    const out = parseStatistics(
      {
        'sensor.a': [
          { start: FROM, end: FROM + HOUR, mean: 5, min: 3, max: 8, state: 4 },
          {
            start: new Date(FROM + HOUR).toISOString(),
            end: new Date(FROM + 2 * HOUR).toISOString(),
            mean: null,
            min: null,
            max: null,
            state: 7,
          },
          {
            start: (FROM + 2 * HOUR) / 1000,
            end: (FROM + 3 * HOUR) / 1000,
            mean: 2,
            min: 1,
            max: 3,
          },
        ],
      },
      FROM,
    );
    expect(out.get('sensor.a')).toEqual([
      { a: FROM, b: FROM + HOUR, mean: 5, lo: 3, hi: 8 },
      { a: FROM + HOUR, b: FROM + 2 * HOUR, mean: 7, lo: 7, hi: 7 },
      { a: FROM + 2 * HOUR, b: FROM + 3 * HOUR, mean: 2, lo: 1, hi: 3 },
    ]);
  });

  it('clamps the start to from, sorts, and skips unusable rows and ids', () => {
    const out = parseStatistics(
      {
        'sensor.a': [
          { start: FROM + HOUR, end: FROM + 2 * HOUR, mean: 2 },
          { start: FROM - HOUR, end: FROM + HOUR, mean: 1 },
          { start: FROM, end: FROM, mean: 9 },
          { start: FROM, end: FROM + HOUR, mean: null, state: null },
          { start: 'x', end: FROM + HOUR, mean: 3 },
          null,
        ],
        'sensor.b': 'x',
        'sensor.c': [],
      },
      FROM,
    );
    expect([...out.keys()]).toEqual(['sensor.a']);
    expect(out.get('sensor.a')?.map((s) => [s.a, s.mean])).toEqual([
      [FROM, 1],
      [FROM + HOUR, 2],
    ]);
  });

  it('answers nothing for a malformed answer', () => {
    expect(parseStatistics(null, FROM).size).toBe(0);
    expect(parseStatistics([], FROM).size).toBe(0);
  });
});

describe('parseStatisticUnits', () => {
  it('maps statistic ids to their unit', () => {
    const out = parseStatisticUnits([
      { statistic_id: 'sensor.a', statistics_unit_of_measurement: 'kWh' },
      { statistic_id: 'sensor.b', statistics_unit_of_measurement: null },
      null,
    ]);
    expect([...out]).toEqual([['sensor.a', 'kWh']]);
    expect(parseStatisticUnits({}).size).toBe(0);
  });
});
