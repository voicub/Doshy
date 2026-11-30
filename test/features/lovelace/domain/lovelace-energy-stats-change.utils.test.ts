import { expect, test } from 'vitest';
import {
  bucketEnergy,
  energyDeltas,
  kwhPerUnit,
  meterStep,
  sumSeries,
} from '@/features/lovelace/domain/lovelace-energy-stats-change.utils';

const H = 3_600_000;
const T0 = Date.UTC(2026, 2, 18, 0);
const row = (i: number, extra: Record<string, unknown>) => ({
  start: T0 + i * H,
  end: T0 + (i + 1) * H,
  ...extra,
});

test('uses change when the row has it, clamping negatives to zero', () => {
  const a = {
    'sensor.e': [
      row(0, { change: 1.5 }),
      row(1, { change: 0 }),
      row(2, { change: -3 }),
      row(3, { change: 2.25 }),
    ],
  };
  expect(energyDeltas(a, 'sensor.e').map((d) => d.v)).toEqual([1.5, 0, 0, 2.25]);
});

test('without change it differences the running sum (the first row has nothing to compare with)', () => {
  const a = {
    'sensor.e': [
      row(0, { sum: 100 }),
      row(1, { sum: 101.2 }),
      row(2, { sum: 101.2 }),
      row(3, { sum: 104 }),
    ],
  };
  const v = energyDeltas(a, 'sensor.e').map((d) => +d.v.toFixed(6));
  expect(v).toEqual([1.2, 0, 2.8]);
});

test('a sum that goes backwards counts as nothing', () => {
  const a = { 'sensor.e': [row(0, { sum: 10 }), row(1, { sum: 9 }), row(2, { sum: 12 })] };
  expect(energyDeltas(a, 'sensor.e').map((d) => d.v)).toEqual([0, 3]);
});

test('a raw meter state: rises count, a reset to zero counts what was measured since, a small dip counts nothing', () => {
  const a = {
    'sensor.m': [
      row(0, { state: 100 }),
      row(1, { state: 102 }),
      row(2, { state: 3 }),
      row(3, { state: 5 }),
      row(4, { state: 4.9 }),
      row(5, { state: 6 }),
    ],
  };
  expect(energyDeltas(a, 'sensor.m').map((d) => +d.v.toFixed(6))).toEqual([2, 3, 2, 0, 1]);
});

test('meterStep fixtures', () => {
  expect(meterStep(10, 12)).toBe(2);
  expect(meterStep(10, 10)).toBe(0);
  expect(meterStep(10, 0.5)).toBe(0.5); // below 10 percent: a reset
  expect(meterStep(10, 9.5)).toBe(0); // a glitch
  expect(meterStep(10, 1)).toBe(0); // exactly 10 percent is still a glitch
});

test('change wins over sum and state in the same row, and mixed rows work', () => {
  const a = {
    'sensor.e': [
      row(0, { sum: 5, state: 5 }),
      row(1, { change: 7, sum: 6, state: 6 }),
      row(2, { sum: 8 }),
    ],
  };
  expect(energyDeltas(a, 'sensor.e').map((d) => d.v)).toEqual([7, 2]);
});

test('rows are placed at the middle of their span and sorted by time', () => {
  const a = { 'sensor.e': [row(1, { change: 2 }), row(0, { change: 1 })] };
  const d = energyDeltas(a, 'sensor.e');
  expect(d.map((x) => x.v)).toEqual([1, 2]);
  expect(d[0].t).toBe(T0 + H / 2);
});

test('accepts ISO strings and seconds, skips rows without a time or value, and a bad answer gives nothing', () => {
  const a = {
    'sensor.e': [
      { start: new Date(T0).toISOString(), change: 1 },
      { start: T0 / 1000 + 3600, change: 2 },
      { change: 9 },
      { start: T0, change: 'x' },
      null,
      { start: T0 + 5 * H, change: Number.NaN },
    ],
  };
  expect(energyDeltas(a, 'sensor.e').map((d) => d.v)).toEqual([1, 2]);
  expect(energyDeltas(null, 'sensor.e')).toEqual([]);
  expect(energyDeltas({ 'sensor.e': 'nope' }, 'sensor.e')).toEqual([]);
  expect(energyDeltas({}, 'sensor.e')).toEqual([]);
});

test('bucketEnergy puts every delta into the bucket that holds it, empty buckets are 0', () => {
  const buckets = [0, 1, 2, 3].map((i) => ({ start: T0 + i * H, end: T0 + (i + 1) * H }));
  const deltas = [
    { t: T0 + 0.5 * H, v: 1 },
    { t: T0 + 0.9 * H, v: 0.5 },
    { t: T0 + 2.5 * H, v: 4 },
    { t: T0 + 10 * H, v: 99 },
    { t: T0 - H, v: 99 },
  ];
  expect(bucketEnergy(deltas, buckets)).toEqual([1.5, 0, 4, 0]);
  expect(bucketEnergy(deltas, [])).toEqual([]);
});

test('a statistics day that starts three hours off still lands in the right local day', () => {
  const day = { start: T0, end: T0 + 24 * H };
  const next = { start: T0 + 24 * H, end: T0 + 48 * H };
  const shifted = {
    'sensor.e': [
      { start: T0 - 3 * H, end: T0 + 21 * H, change: 5 },
      { start: T0 + 21 * H, end: T0 + 45 * H, change: 6 },
    ],
  };
  expect(bucketEnergy(energyDeltas(shifted, 'sensor.e'), [day, next])).toEqual([5, 6]);
});

test('sumSeries adds series and tolerates short ones', () => {
  expect(
    sumSeries(
      [
        [1, 2, 3],
        [10, 20],
      ],
      3,
    ),
  ).toEqual([11, 22, 3]);
  expect(sumSeries([], 2)).toEqual([0, 0]);
});

test('units to kWh', () => {
  expect(kwhPerUnit('kWh')).toBe(1);
  expect(kwhPerUnit('Wh')).toBe(0.001);
  expect(kwhPerUnit('MWh')).toBe(1000);
  expect(kwhPerUnit('GJ')).toBe(1);
  expect(kwhPerUnit(undefined)).toBe(1);
});
