import { expect, test } from 'vitest';
import {
  bucketLabel,
  bucketsOf,
  bucketTitle,
  canGoNext,
  completedBuckets,
  grainOf,
  isCurrent,
  labelStep,
  periodAt,
  periodEnd,
  periodKey,
  periodLabel,
  shiftPeriod,
  startOfUnit,
  stepStart,
  zoomTarget,
} from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';

process.env.TZ = 'Europe/Bucharest';

const local = (y: number, m: number, d: number, h = 0): number =>
  new Date(y, m - 1, d, h).getTime();
const NOON = local(2026, 3, 18, 12); // Wednesday

test('starts of the units are local midnights, the week starts on the chosen weekday', () => {
  expect(startOfUnit('day', NOON)).toBe(local(2026, 3, 18));
  expect(startOfUnit('week', NOON)).toBe(local(2026, 3, 16)); // Monday
  expect(startOfUnit('week', NOON, 0)).toBe(local(2026, 3, 15)); // Sunday
  expect(startOfUnit('week', NOON, 6)).toBe(local(2026, 3, 14)); // Saturday
  expect(startOfUnit('month', NOON)).toBe(local(2026, 3, 1));
  expect(startOfUnit('year', NOON)).toBe(local(2026, 1, 1));
});

test('a Monday is the start of its own week, a Sunday belongs to the week before', () => {
  expect(startOfUnit('week', local(2026, 3, 16, 3))).toBe(local(2026, 3, 16));
  expect(startOfUnit('week', local(2026, 3, 22, 23))).toBe(local(2026, 3, 16));
});

test('stepping crosses month and year ends', () => {
  expect(stepStart('month', local(2026, 1, 1), -1)).toBe(local(2025, 12, 1));
  expect(stepStart('month', local(2026, 12, 1), 1)).toBe(local(2027, 1, 1));
  expect(stepStart('day', local(2026, 2, 28), 1)).toBe(local(2026, 3, 1));
  expect(stepStart('week', local(2026, 3, 16), -1)).toBe(local(2026, 3, 9));
  expect(stepStart('year', local(2026, 1, 1), -2)).toBe(local(2024, 1, 1));
});

test('shiftPeriod and periodEnd agree', () => {
  const p = periodAt('month', NOON);
  expect(periodEnd(p)).toBe(local(2026, 4, 1));
  expect(shiftPeriod(p, 1).start).toBe(periodEnd(p));
  expect(shiftPeriod(shiftPeriod(p, -3), 3)).toEqual(p);
  expect(periodKey(p)).toBe(`month${p.start}`);
});

test('bucket counts: 24 hours, 7 days, the days of the month, 12 months', () => {
  expect(bucketsOf(periodAt('day', NOON))).toHaveLength(24);
  expect(bucketsOf(periodAt('week', NOON))).toHaveLength(7);
  expect(bucketsOf(periodAt('month', NOON))).toHaveLength(31);
  expect(bucketsOf(periodAt('month', local(2026, 2, 10)))).toHaveLength(28);
  expect(bucketsOf(periodAt('month', local(2028, 2, 10)))).toHaveLength(29);
  expect(bucketsOf(periodAt('year', NOON))).toHaveLength(12);
});

test('buckets are contiguous and cover the period exactly', () => {
  for (const unit of ['day', 'week', 'month', 'year'] as const) {
    const p = periodAt(unit, NOON);
    const b = bucketsOf(p);
    expect(b[0].start).toBe(p.start);
    expect(b[b.length - 1].end).toBe(periodEnd(p));
    b.slice(1).forEach((x, i) => expect(x.start).toBe(b[i].end));
  }
});

test('a day with a clock change has 23 or 25 hourly buckets and still ends at midnight', () => {
  const spring = periodAt('day', local(2026, 3, 29, 12));
  const autumn = periodAt('day', local(2026, 10, 25, 12));
  expect(bucketsOf(spring)).toHaveLength(23);
  expect(bucketsOf(autumn)).toHaveLength(25);
  expect(bucketsOf(spring)[22].end).toBe(periodEnd(spring));
});

test('grains match the units', () => {
  expect(grainOf('day')).toBe('hour');
  expect(grainOf('week')).toBe('day');
  expect(grainOf('month')).toBe('day');
  expect(grainOf('year')).toBe('month');
});

test('current period, going forward and completed buckets', () => {
  const day = periodAt('day', NOON);
  expect(isCurrent(day, NOON)).toBe(true);
  expect(isCurrent(shiftPeriod(day, -1), NOON)).toBe(false);
  expect(canGoNext(day, NOON)).toBe(false);
  expect(canGoNext(shiftPeriod(day, -1), NOON)).toBe(true);
  expect(completedBuckets(day, NOON)).toBe(12); // hours 0..11 have ended, the 12th is running
  expect(completedBuckets(shiftPeriod(day, -1), NOON)).toBe(24);
  expect(completedBuckets(shiftPeriod(day, 1), NOON)).toBe(0);
  expect(completedBuckets(periodAt('year', NOON), NOON)).toBe(2); // January and February
});

test('zooming: a year bar opens its month, month and week bars their day, a day has no finer view', () => {
  const [jan] = bucketsOf(periodAt('year', NOON));
  expect(zoomTarget('year', jan)).toEqual({ unit: 'month', start: jan.start });
  const [d1] = bucketsOf(periodAt('month', NOON));
  expect(zoomTarget('month', d1)).toEqual({ unit: 'day', start: d1.start });
  expect(zoomTarget('week', d1)).toEqual({ unit: 'day', start: d1.start });
  expect(zoomTarget('day', d1)).toBeNull();
});

test('labels of periods', () => {
  const day = periodAt('day', NOON);
  expect(periodLabel(day, NOON, 'en')).toBe('Today');
  expect(periodLabel(shiftPeriod(day, -1), NOON, 'en')).toBe('Yesterday');
  expect(periodLabel(shiftPeriod(day, -1), NOON, 'en', { yesterday: 'Ieri' })).toBe('Ieri');
  expect(periodLabel(shiftPeriod(day, -5), NOON, 'en')).toContain('13');
  expect(periodLabel(periodAt('week', NOON), NOON, 'en-GB')).toMatch(/^16.+22 Mar$/);
  expect(periodLabel(periodAt('week', local(2026, 3, 30)), NOON, 'en-GB')).toMatch(
    /^30 Mar.+5 Apr$/,
  );
  expect(periodLabel(periodAt('month', NOON), NOON, 'en')).toBe('March 2026');
  expect(periodLabel(periodAt('year', NOON), NOON, 'en')).toBe('2026');
  expect(periodLabel(periodAt('day', local(2024, 5, 3)), NOON, 'en')).toContain('2024');
});

test('labels of buckets', () => {
  const [h0, h1] = bucketsOf(periodAt('day', NOON));
  expect(bucketLabel('day', h0, 'en')).toBe('00');
  expect(bucketLabel('day', h1, 'en')).toBe('01');
  const [mon] = bucketsOf(periodAt('week', NOON));
  expect(bucketLabel('week', mon, 'en')).toBe('Mon');
  const [d1] = bucketsOf(periodAt('month', NOON));
  expect(bucketLabel('month', d1, 'en')).toBe('1');
  const [jan] = bucketsOf(periodAt('year', NOON));
  expect(bucketLabel('year', jan, 'en')).toBe('Jan');
  expect(bucketTitle('day', h1, 'en')).toBe('01:00 - 02:00');
  expect(bucketTitle('year', jan, 'en')).toBe('January 2026');
  expect(bucketTitle('month', d1, 'en-GB')).toBe('Sun 1 Mar');
});

test('label step thins labels so they fit', () => {
  expect(labelStep(24, 240, 24)).toBe(3);
  expect(labelStep(12, 600, 24)).toBe(1);
  expect(labelStep(31, 310, 20)).toBe(3);
  expect(labelStep(0, 100, 20)).toBe(1);
  expect(labelStep(10, 0, 20)).toBe(1);
});
