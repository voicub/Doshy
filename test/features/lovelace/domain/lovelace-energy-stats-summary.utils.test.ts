import { expect, test } from 'vitest';
import {
  comparePeriods,
  metricUpTo,
  risingIsGood,
  summarize,
} from '@/features/lovelace/domain/lovelace-energy-stats-summary.utils';

// a day in three buckets (morning, noon, evening), kWh
const day = {
  solar: [0, 6, 0],
  gridImport: [2, 0, 3],
  gridExport: [0, 4, 0],
  batteryOut: [0, 0, 0],
  batteryIn: [0, 0, 0],
};

test('summary by hand: home use per bucket, totals, self-sufficiency and self-consumption', () => {
  const s = summarize(day, 3);
  expect(s.buckets.map((b) => b.flows.home)).toEqual([2, 2, 3]);
  expect(s.totals).toEqual({
    home: 7,
    solar: 6,
    gridImport: 5,
    gridExport: 4,
    batteryOut: 0,
    batteryIn: 0,
  });
  // solar covered 2 of the 7 kWh, the grid 5
  expect(s.selfSufficiency).toBeCloseTo(2 / 7, 9);
  // 2 of the 6 solar kWh were used, 4 exported
  expect(s.selfConsumption).toBeCloseTo(2 / 6, 9);
});

test('summary tolerates short, negative and NaN series and an empty period', () => {
  const s = summarize(
    { solar: [-3, Number.NaN], gridImport: [1], gridExport: [], batteryOut: [], batteryIn: [] },
    3,
  );
  expect(s.totals).toEqual({
    home: 1,
    solar: 0,
    gridImport: 1,
    gridExport: 0,
    batteryOut: 0,
    batteryIn: 0,
  });
  expect(s.buckets).toHaveLength(3);
  const empty = summarize(
    { solar: [], gridImport: [], gridExport: [], batteryOut: [], batteryIn: [] },
    0,
  );
  expect(empty.selfSufficiency).toBeNull();
  expect(empty.selfConsumption).toBeNull();
});

test('metrics over the first buckets only', () => {
  const s = summarize(day, 3);
  expect(metricUpTo(s, 'consumption')).toBe(7);
  expect(metricUpTo(s, 'consumption', 2)).toBe(4);
  expect(metricUpTo(s, 'solar', 1)).toBe(0);
  expect(metricUpTo(s, 'import')).toBe(5);
  expect(metricUpTo(s, 'export', 3)).toBe(4);
  expect(metricUpTo(s, 'import', 0)).toBe(0);
  expect(risingIsGood('solar')).toBe(true);
  expect(risingIsGood('consumption')).toBe(false);
});

test('comparison is like for like while the period is still running', () => {
  const cur = summarize(
    {
      solar: [0, 0, 0],
      gridImport: [3, 0, 0],
      gridExport: [0, 0, 0],
      batteryOut: [0, 0, 0],
      batteryIn: [0, 0, 0],
    },
    3,
  );
  const prev = summarize(day, 3);
  // only the first bucket of the current period has happened: 3 against the 2 of the same hour yesterday
  const part = comparePeriods(cur, prev, 'consumption', 1);
  expect(part.current).toBe(3);
  expect(part.previous).toBe(2);
  expect(part.pct).toBeCloseTo(50, 9);
  // a full period against a full period
  const full = comparePeriods(
    prev,
    summarize(
      {
        solar: [0, 0, 0],
        gridImport: [7, 0, 0],
        gridExport: [0, 0, 0],
        batteryOut: [0, 0, 0],
        batteryIn: [0, 0, 0],
      },
      3,
    ),
    'consumption',
    3,
  );
  expect(full.pct).toBeCloseTo(0, 9);
  // nothing before: no percentage
  expect(
    comparePeriods(
      prev,
      summarize({ solar: [], gridImport: [], gridExport: [], batteryOut: [], batteryIn: [] }, 3),
      'consumption',
      3,
    ).pct,
  ).toBeNull();
});
