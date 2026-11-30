import { expect, test } from 'vitest';
import {
  STAT_BUCKET_MS,
  statWattsOf,
  sumStatWatts,
} from '@/features/lovelace/domain/lovelace-energy-flow-stats-power.utils';

test('statWattsOf reads the newest complete bucket of a statistic', () => {
  const now = 1_000_000_000;
  const rows = {
    a: {
      points: [
        { t: now - 3 * STAT_BUCKET_MS, v: 0.05 },
        { t: now - 2 * STAT_BUCKET_MS, v: 0.1 },
      ],
      unit: 'kWh',
    },
  };
  expect(statWattsOf(rows, 'a', now)).toBeCloseTo(1200);
  expect(statWattsOf(rows, 'missing', now)).toBeNull();
  expect(statWattsOf({ b: { points: [], unit: 'kWh' } }, 'b', now)).toBeNull();
  expect(
    statWattsOf({ c: { points: [{ t: now - 2 * STAT_BUCKET_MS, v: 100 }], unit: 'Wh' } }, 'c', now),
  ).toBeCloseTo(1200);
});

test('sumStatWatts adds what is known and is null when nothing is', () => {
  const known = new Map([
    ['a', 100],
    ['b', 250],
  ]);
  expect(sumStatWatts(known, ['a', 'b'])).toBe(350);
  expect(sumStatWatts(known, ['a', 'zzz'])).toBe(100);
  expect(sumStatWatts(known, ['zzz'])).toBeNull();
  expect(sumStatWatts(known, [])).toBeNull();
  expect(sumStatWatts(new Map([['z', 0]]), ['z'])).toBe(0);
});
