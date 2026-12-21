import { expect, test } from 'vitest';
import { trendOf, baseSeries } from '@/features/lovelace/domain/lovelace-health-trend.utils';

// Synthetic readings only. Local time throughout: a "day" is a local day, as in the health trend maths.
const NOW = new Date(2026, 5, 10, 14, 0).getTime();
const at = (daysAgo: number, hour: number) => new Date(2026, 5, 10 - daysAgo, hour, 0).getTime();

/** a counter that climbs through each day and resets at midnight */
const stepsFor = (days: Record<number, number>) =>
  Object.entries(days).flatMap(([ago, total]) =>
    [8, 12, 16, 20].map((h, i) => ({ t: at(Number(ago), h), v: Math.round((total * (i + 1)) / 4) })),
  );

const base = { entity: 'sensor.s', unit: 'steps', period: 'week' as const, system: 'metric' as const, now: NOW, height: 64 };

test('totals become one bar per day; today is drawn but not counted as a low day', () => {
  const pts = stepsFor({ 6: 8000, 5: 10000, 4: 9000, 3: 7000, 2: 12000, 1: 9500, 0: 1500 }).sort((a, b) => a.t - b.t);
  const t = trendOf({ ...base, metric: 'steps', points: pts, goal: 8000 });
  expect(t.kind).toBe('bars');
  expect(t.bars).toHaveLength(7);
  expect(t.bars.every((b) => b.has)).toBe(true);
  expect(t.bars[6].today).toBe(true);
  expect(t.lo).toBe('7,000');
  expect(t.hi).toBe('12,000');
  expect(t.avg).toBe('9,250');
  expect(t.days).toBe(6);
  expect(t.streak).toEqual({ current: 2, best: 3 });
  expect(t.goalY).not.toBeNull();
});

test('a day without readings is a gap in the row, not a missing slot', () => {
  const pts = stepsFor({ 6: 8000, 4: 9000, 2: 12000 }).sort((a, b) => a.t - b.t);
  const t = trendOf({ ...base, metric: 'steps', points: pts });
  expect(t.bars).toHaveLength(7);
  expect(t.bars.filter((b) => b.has)).toHaveLength(3);
  expect(t.bars[1]).toMatchObject({ has: false, h: 0, text: '' });
});

test('a reading becomes a line of daily means and keeps the units the owner reads', () => {
  const pts = [6, 5, 4, 3, 2, 1].flatMap((ago, i) => [10, 14, 18].map((h) => ({ t: at(ago, h), v: 60 + i * 2 })));
  const t = trendOf({ ...base, metric: 'heart_rate', unit: 'bpm', points: pts });
  expect(t.kind).toBe('line');
  expect(t.line.startsWith('M')).toBe(true);
  expect(t.avg).toBe('65 bpm');
  expect(t.bars).toEqual([]);
  expect(t.streak).toBeNull();
});

test('distance in km or miles from a sensor in metres, imperial on request', () => {
  const pts = [{ t: at(2, 20), v: 5200 }, { t: at(1, 20), v: 6400 }];
  const metric = trendOf({ ...base, metric: 'distance', unit: 'm', points: pts });
  expect(metric.hi).toBe('6.4 km');
  const imperial = trendOf({ ...base, metric: 'distance', unit: 'm', points: pts, system: 'imperial' });
  expect(imperial.hi).toBe('3.98 mi');
});

test('sleep nights are the value held at noon of each day, shown as hours and minutes', () => {
  const pts = [3, 2, 1, 0].flatMap((ago, i) => [at(ago, 9), at(ago, 15)].map((t) => ({ t, v: 420 + i * 10 })));
  const t = trendOf({ ...base, metric: 'sleep', unit: 'min', points: pts });
  expect(t.kind).toBe('bars');
  expect(t.bars.filter((b) => b.has)).toHaveLength(4);
  expect(t.hi).toBe('7 h 30 min');
});

test('no readings at all is an empty plot, never a crash', () => {
  const t = trendOf({ ...base, metric: 'steps', points: [] });
  expect(t.days).toBe(0);
  expect(t.avg).toBe('');
  expect(t.bars.every((b) => !b.has)).toBe(true);
  expect(trendOf({ ...base, metric: 'heart_rate', unit: 'bpm', points: [] }).line).toBe('');
});

test('readings in a unit the metric cannot read are dropped', () => {
  const s = baseSeries('steps', [{ t: 1, v: 5 }], 'bananas');
  expect(s.t).toEqual([]);
});
