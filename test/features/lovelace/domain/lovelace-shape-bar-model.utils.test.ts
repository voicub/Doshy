import { expect, test } from 'vitest';
import { buildBars } from '@/features/lovelace/domain/lovelace-shape-bar-model.utils';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';

const row = (key: string, value: number | null, extra: Partial<ShapeRow> = {}): ShapeRow => ({
  key,
  name: key,
  value,
  unit: 'W',
  ...extra,
});

test('bars share one scale rounded up from the largest value', () => {
  const m = buildBars([row('a', 30), row('b', 60)], { mode: 'bars' });
  expect(m.scale).toEqual({ min: 0, max: 60 });
  expect(m.rows.map((r) => r.frac)).toEqual([0.5, 1]);
  expect(m.unit).toBe('W');
  expect(m.ticks.length).toBeGreaterThan(2);
});

test('ranking sorts largest first, cuts to top N and numbers', () => {
  const m = buildBars([row('a', 1), row('b', 9), row('c', 5)], { mode: 'ranking', top: 2 });
  expect(m.rows.map((r) => [r.rank, r.row.key])).toEqual([
    [1, 'b'],
    [2, 'c'],
  ]);
  expect(
    buildBars([row('a', 1), row('b', 9)], { mode: 'ranking', sort: 'none' }).rows[0].row.key,
  ).toBe('a');
  expect(buildBars([row('a', 1), row('b', 9)], { mode: 'bars', sort: 'asc' }).rows[0].row.key).toBe(
    'a',
  );
});

test('progress uses 0 to 100 by default and the row own min and max', () => {
  const m = buildBars([row('a', 25), row('b', 5, { min: 0, max: 10 })], { mode: 'progress' });
  expect(m.rows[0].frac).toBe(0.25);
  expect(m.rows[1].frac).toBe(0.5);
  expect(buildBars([row('a', 25)], { mode: 'progress', max: 50 }).rows[0].frac).toBe(0.5);
});

test('targets come from the row or the card, as a fraction of the scale', () => {
  const m = buildBars([row('a', 4, { target: 5 }), row('b', 4)], {
    mode: 'bars',
    max: 10,
    target: 8,
  });
  expect(m.rows[0].target).toBe(0.5);
  expect(m.rows[1].target).toBe(0.8);
  expect(m.rows[1].targetValue).toBe(8);
  expect(buildBars([row('a', 4)], { mode: 'bars' }).rows[0].target).toBeUndefined();
  expect(buildBars([row('a', 4, { target: 100 })], { mode: 'bars' }).scale.max).toBe(100);
});

test('bullet bars carry bands, other modes none', () => {
  const m = buildBars([row('a', 4)], { mode: 'bullet', max: 9 });
  expect(m.rows[0].bands).toHaveLength(3);
  const custom = buildBars([row('a', 4)], {
    mode: 'bullet',
    max: 10,
    bands: [{ to: 5, color: 'red' }, { to: 10 }],
  });
  expect(custom.rows[0].bands.map((b) => b.to)).toEqual([0.5, 1]);
  expect(buildBars([row('a', 4)], { mode: 'bars' }).rows[0].bands).toEqual([]);
});

test('stacked rows get segments that add up to the bar', () => {
  const parts = [
    { key: 'p1', name: 'p1', value: 20 },
    { key: 'p2', name: 'p2', value: 30 },
  ];
  const m = buildBars([row('a', 50, { parts })], { mode: 'bars', max: 100 });
  expect(m.rows[0].frac).toBe(0.5);
  expect(m.rows[0].segments.map((s) => [s.from, s.to])).toEqual([
    [0, 0.2],
    [0.2, 0.5],
  ]);
});

test('missing values draw as empty bars, no rows gives no bars', () => {
  const m = buildBars([row('a', null), row('b', 3)], { mode: 'bars' });
  expect(m.rows.find((r) => r.row.key === 'a')!.frac).toBe(0);
  expect(buildBars([], { mode: 'bars' }).rows).toEqual([]);
  expect(buildBars([row('a', null)], { mode: 'bars' }).scale).toEqual({ min: 0, max: 1 });
});
