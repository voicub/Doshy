import { expect, test } from 'vitest';
import {
  fitGrid,
  gridFrame,
  heatValues,
  slotKey,
  summarize,
  thinLabels,
  thinRows,
  type FrameInput,
} from '@/features/lovelace/domain/lovelace-grid-heatmap.utils';

const NOW = new Date(2026, 10, 30, 12).getTime(); // Monday
const at = (y: number, m: number, d: number, h = 0): number => new Date(y, m, d, h).getTime();
const base: FrameInput = {
  mode: 'calendar',
  now: NOW,
  range: 'weeks',
  count: 4,
  weekStart: 'monday',
  locale: 'en-US',
};

test('the calendar frame labels Monday, Wednesday and Friday on the rows they sit on', () => {
  const f = gridFrame(base);
  expect(f.rows).toBe(7);
  expect(f.cols).toBe(4);
  expect(f.rowLabels.map((l) => [l.index, l.text])).toEqual([
    [0, 'Mon'],
    [2, 'Wed'],
    [4, 'Fri'],
  ]);
  expect(
    gridFrame({ ...base, weekStart: 'sunday' }).rowLabels.map((l) => [l.index, l.text]),
  ).toEqual([
    [1, 'Mon'],
    [3, 'Wed'],
    [5, 'Fri'],
  ]);
  expect(f.nowKey).toBe('2026-11-30');
  expect(f.cells[0].title).toContain('Nov');
});

test('the hours frame is 7 weekdays by 24 hours with a titled cell each', () => {
  const f = gridFrame({ ...base, mode: 'hours' });
  expect(f.cells).toHaveLength(168);
  expect(f.rows).toBe(7);
  expect(f.cols).toBe(24);
  expect(f.cells[0]).toEqual({ key: '0-0', row: 0, col: 0, title: 'Mon 00:00 to 01:00' });
  expect(f.cells[23].title).toBe('Mon 23:00 to 00:00');
  expect(f.nowKey).toBe(slotKey(0, 12));
  expect(f.colLabels.map((l) => l.text)).toEqual(['0', '3', '6', '9', '12', '15', '18', '21']);
  expect(f.rowLabels).toHaveLength(7);
  expect(gridFrame({ ...base, mode: 'hours', weekStart: 'sunday' }).nowKey).toBe(slotKey(1, 12));
});

test('the month frame has a row per month and labels the days', () => {
  const f = gridFrame({ ...base, mode: 'month', count: 3 });
  expect(f.rows).toBe(3);
  expect(f.cols).toBe(31);
  expect(f.rowLabels.map((l) => l.text)).toEqual(['Sep', 'Oct', 'Nov']);
  expect(f.colLabels.map((l) => l.text)).toEqual(['1', '5', '10', '15', '20', '25', '30']);
  expect(f.colLabels[1].index).toBe(4);
  const years = gridFrame({ ...base, mode: 'month', count: 6, now: at(2026, 1, 15, 12) });
  expect(years.rowLabels[0].text).toBe('Sep 25');
});

test('heatValues: one value per day for the calendar, per slot for hours', () => {
  const pts = [
    { t: at(2026, 10, 29, 8), v: 2 },
    { t: at(2026, 10, 29, 9), v: 4 },
    { t: at(2026, 10, 30, 8), v: 10 },
  ];
  const days = heatValues('calendar', pts, 'sum', 'monday');
  expect(days.get('2026-11-29')).toBe(6);
  expect(heatValues('month', pts, 'mean', 'monday').get('2026-11-29')).toBe(3);
  const slots = heatValues('hours', pts, 'mean', 'monday');
  expect(slots.get(slotKey(0, 8))).toBe(10);
  expect(slots.get(slotKey(6, 8))).toBe(2);
  expect(slots.size).toBe(3);
  expect(heatValues('hours', [], 'mean', 'monday').size).toBe(0);
});

test('summarize finds the range, the peak and the low among cells of the frame only', () => {
  const frame = gridFrame(base);
  const values = new Map([
    ['2026-11-30', 8],
    ['2026-11-12', 2],
    ['2026-11-20', 5],
    ['2020-01-01', 999],
  ]);
  const s = summarize(frame, values);
  expect(s).toMatchObject({ min: 2, max: 8, count: 3 });
  expect(s?.mean).toBe(5);
  expect(s?.peak?.key).toBe('2026-11-30');
  expect(s?.low?.key).toBe('2026-11-12');
  expect(summarize(frame, new Map())).toBeNull();
  expect(summarize(frame, new Map([['2020-01-01', 1]]))).toBeNull();
});

test('fitGrid makes square cells as wide as the width allows', () => {
  const f = fitGrid({
    avail: 366,
    cols: 26,
    rows: 7,
    gap: 3,
    cellSize: 0,
    labelW: 24,
    square: true,
  });
  expect(f.cellW).toBeCloseTo((342 - 25 * 3) / 26, 6);
  expect(f.cellH).toBe(f.cellW);
  expect(f.gap).toBe(3);
  expect(f.width).toBeCloseTo(366, 6);
  expect(f.overflow).toBe(false);
  expect(f.height).toBeCloseTo(7 * f.cellW + 6 * 3, 6);
});

test('fitGrid shrinks the gap before the cells get tiny', () => {
  const f = fitGrid({
    avail: 366,
    cols: 53,
    rows: 7,
    gap: 3,
    cellSize: 0,
    labelW: 26,
    square: true,
  });
  expect(f.gap).toBeLessThan(3);
  expect(f.gap).toBeGreaterThanOrEqual(1);
  expect(f.cellW).toBeGreaterThanOrEqual(3.99);
  expect(f.overflow).toBe(false);
});

test('fitGrid caps squares, stretches the others, and honours a fixed size with overflow', () => {
  const sq = fitGrid({
    avail: 1400,
    cols: 10,
    rows: 7,
    gap: 3,
    cellSize: 0,
    labelW: 24,
    square: true,
  });
  expect(sq.cellW).toBe(26);
  expect(sq.cellH).toBe(26);
  expect(sq.overflow).toBe(false);
  const wide = fitGrid({
    avail: 1400,
    cols: 24,
    rows: 7,
    gap: 3,
    cellSize: 0,
    labelW: 30,
    square: false,
  });
  expect(wide.cellW).toBeGreaterThan(50);
  expect(wide.cellH).toBe(30);
  const narrow = fitGrid({
    avail: 366,
    cols: 24,
    rows: 7,
    gap: 2,
    cellSize: 0,
    labelW: 30,
    square: false,
  });
  expect(narrow.cellH).toBeGreaterThanOrEqual(11);
  const fixed = fitGrid({
    avail: 300,
    cols: 40,
    rows: 7,
    gap: 2,
    cellSize: 20,
    labelW: 20,
    square: true,
  });
  expect([fixed.cellW, fixed.cellH]).toEqual([20, 20]);
  expect(fixed.overflow).toBe(true);
  expect(fixed.width).toBe(20 + 40 * 20 + 39 * 2);
});

test('fitGrid survives one column, no gap and a tiny width', () => {
  const one = fitGrid({
    avail: 200,
    cols: 1,
    rows: 1,
    gap: 3,
    cellSize: 0,
    labelW: 0,
    square: true,
  });
  expect(one.cellW).toBe(26);
  const tiny = fitGrid({
    avail: 10,
    cols: 53,
    rows: 7,
    gap: 0,
    cellSize: 0,
    labelW: 20,
    square: true,
  });
  expect(tiny.cellW).toBeGreaterThanOrEqual(2);
  expect(Number.isFinite(tiny.width)).toBe(true);
  expect(
    fitGrid({ avail: 100, cols: 0, rows: 0, gap: 0, cellSize: 0, labelW: 0, square: true }).cellW,
  ).toBeGreaterThan(0);
});

test('thinLabels keeps labels that do not collide', () => {
  const labels = [0, 1, 2, 6, 7, 12].map((index) => ({ index, text: 'Mar' }));
  const kept = thinLabels(labels, 10, 6);
  expect(kept.map((l) => l.index)).toEqual([0, 6, 12]);
  expect(thinLabels([], 10, 6)).toEqual([]);
});

test('thinRows keeps rows a line apart', () => {
  const rows = [0, 2, 4].map((index) => ({ index, text: 'x' }));
  expect(thinRows(rows, 20, 16).map((l) => l.index)).toEqual([0, 2, 4]);
  expect(thinRows(rows, 6.5, 16).map((l) => l.index)).toEqual([0, 4]);
});
