import { expect, test } from 'vitest';
import {
  inset,
  squarify,
  squarifyGroups,
  type Rect,
} from '@/features/lovelace/domain/lovelace-shape-squarify.utils';

const R: Rect = { x: 0, y: 0, w: 600, h: 400 };
const items = (...values: number[]) => values.map((value, i) => ({ key: `k${i}`, value }));
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w - 1e-6 &&
  b.x < a.x + a.w - 1e-6 &&
  a.y < b.y + b.h - 1e-6 &&
  b.y < a.y + a.h - 1e-6;

test('areas are proportional to values and fill the rect', () => {
  const cells = squarify(items(6, 6, 4, 3, 2, 2, 1), R);
  expect(cells).toHaveLength(7);
  const total = 24;
  for (const c of cells) expect((c.w * c.h) / (R.w * R.h)).toBeCloseTo(c.item.value / total, 6);
  expect(cells.reduce((s, c) => s + c.w * c.h, 0)).toBeCloseTo(R.w * R.h);
});

test('cells stay inside the rect and never overlap', () => {
  const cells = squarify(items(50, 20, 10, 8, 5, 4, 2, 1, 0.5), R);
  for (const c of cells) {
    expect(c.x).toBeGreaterThanOrEqual(-1e-6);
    expect(c.y).toBeGreaterThanOrEqual(-1e-6);
    expect(c.x + c.w).toBeLessThanOrEqual(R.w + 1e-6);
    expect(c.y + c.h).toBeLessThanOrEqual(R.h + 1e-6);
  }
  for (let i = 0; i < cells.length; i++)
    for (let j = i + 1; j < cells.length; j++) expect(overlap(cells[i], cells[j])).toBe(false);
});

test('aspect ratios stay reasonable for even values', () => {
  const cells = squarify(items(1, 1, 1, 1, 1, 1), { x: 0, y: 0, w: 300, h: 200 });
  for (const c of cells) expect(Math.max(c.w / c.h, c.h / c.w)).toBeLessThan(2.1);
});

test('largest first, junk dropped, empty and degenerate rects give nothing', () => {
  const cells = squarify(items(1, 5, 0, -2, Number.NaN), R);
  expect(cells.map((c) => c.item.value)).toEqual([5, 1]);
  expect(squarify([], R)).toEqual([]);
  expect(squarify(items(1), { x: 0, y: 0, w: 0, h: 10 })).toEqual([]);
  expect(squarify(items(1), { x: 0, y: 0, w: 10, h: -1 })).toEqual([]);
  const one = squarify(items(7), R);
  expect([one[0].x, one[0].y, one[0].w, one[0].h]).toEqual([
    0,
    0,
    expect.closeTo(600, 6),
    expect.closeTo(400, 6),
  ]);
});

test('works with an offset rect and a tall rect', () => {
  const cells = squarify(items(3, 2, 1), { x: 10, y: 20, w: 100, h: 400 });
  expect(Math.min(...cells.map((c) => c.x))).toBeCloseTo(10);
  expect(Math.min(...cells.map((c) => c.y))).toBeCloseTo(20);
  expect(cells.reduce((s, c) => s + c.w * c.h, 0)).toBeCloseTo(40000);
});

test('inset never goes below nothing', () => {
  expect(inset({ x: 0, y: 0, w: 10, h: 10 }, 2)).toEqual({ x: 2, y: 2, w: 6, h: 6 });
  expect(inset({ x: 0, y: 0, w: 10, h: 4 }, 9)).toEqual({ x: 2, y: 2, w: 6, h: 0 });
});

test('squarifyGroups frames groups, keeps a header and fits cells in the frame', () => {
  const groups = [
    { key: 'g1', name: 'A', value: 9, items: items(5, 4) },
    { key: 'g2', name: 'B', value: 3, items: items(2, 1) },
  ];
  const laid = squarifyGroups(groups, R, { header: 18, pad: 2 });
  expect(laid).toHaveLength(2);
  for (const g of laid) {
    expect(g.header.h).toBe(18);
    for (const c of g.cells) {
      expect(c.x).toBeGreaterThanOrEqual(g.frame.x - 1e-6);
      expect(c.y).toBeGreaterThanOrEqual(g.frame.y + g.header.h - 1e-6);
      expect(c.x + c.w).toBeLessThanOrEqual(g.frame.x + g.frame.w + 1e-6);
      expect(c.y + c.h).toBeLessThanOrEqual(g.frame.y + g.frame.h + 1e-6);
    }
  }
  expect(laid[0].frame.w * laid[0].frame.h).toBeGreaterThan(laid[1].frame.w * laid[1].frame.h);
});

test('squarifyGroups drops the header from small frames', () => {
  const laid = squarifyGroups(
    [{ key: 'g', name: 'A', value: 1, items: items(1) }],
    { x: 0, y: 0, w: 40, h: 30 },
    { header: 18 },
  );
  expect(laid[0].header.h).toBe(0);
  expect(squarifyGroups([], R)).toEqual([]);
});
