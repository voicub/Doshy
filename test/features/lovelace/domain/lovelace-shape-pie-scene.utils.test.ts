import { expect, test } from 'vitest';
import {
  arrangeItems,
  buildPie,
  itemsFromRows,
  OTHER_KEY,
  pieGeometry,
  type PieOptions,
} from '@/features/lovelace/domain/lovelace-shape-pie-scene.utils';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';

const row = (key: string, value: number | null, group?: string): ShapeRow => ({
  key,
  name: key,
  value,
  unit: 'W',
  group,
});
const base: PieOptions = {
  variant: 'donut',
  sort: 'desc',
  minPercent: 0,
  top: 0,
  otherLabel: 'Other',
  hidden: new Set(),
  inner: 0.6,
  start: 0,
  gap: 2,
  corner: 3,
  roseMode: 'area',
  cx: 160,
  cy: 160,
  radius: 110,
};
const rows = [
  row('a', 50),
  row('b', 30),
  row('c', 12),
  row('d', 5),
  row('e', 3),
  row('z', 0),
  row('n', null),
];

test('itemsFromRows drops zero, negative and missing', () => {
  expect(
    itemsFromRows([row('a', 1), row('b', 0), row('c', -4), row('d', null)]).map((i) => i.key),
  ).toEqual(['a']);
});

test('arrangeItems sorts and merges the small ones into a last other item', () => {
  const items = arrangeItems(itemsFromRows([row('s', 1), row('x', 90), row('t', 2), row('y', 7)]), {
    sort: 'desc',
    minPercent: 5,
    top: 0,
    otherLabel: 'Rest',
  });
  expect(items.map((i) => i.key)).toEqual(['x', 'y', OTHER_KEY]);
  const other = items[2];
  expect(other.value).toBe(3);
  expect(other.name).toBe('Rest');
  expect(other.mergedNames).toEqual(['t', 's']);
});

test('buildPie donut: slices share the ring, total is the visible sum', () => {
  const s = buildPie(rows, base);
  expect(s.slices).toHaveLength(5);
  expect(s.total).toBe(100);
  expect(s.hole).toBeCloseTo(66);
  expect(s.slices.reduce((t, x) => t + x.frac, 0)).toBeCloseTo(1);
  expect(s.slices[0].r0).toBeCloseTo(66);
  expect(s.slices[0].r1).toBe(110);
  expect(s.slices.every((x) => x.d.startsWith('M'))).toBe(true);
});

test('hidden slices leave the drawing but stay in items, and the shares renormalise', () => {
  const s = buildPie(rows, { ...base, hidden: new Set(['a']) });
  expect(s.items).toHaveLength(5);
  expect(s.slices).toHaveLength(4);
  expect(s.total).toBe(50);
  expect(s.slices[0].frac).toBeCloseTo(0.6);
  const none = buildPie(rows, { ...base, hidden: new Set(rows.map((r) => r.key)) });
  expect(none.slices).toEqual([]);
  expect(none.items).toHaveLength(5);
});

test('pie has no hole, half sweeps 180 degrees from the left, rose has equal angles', () => {
  expect(buildPie(rows, { ...base, variant: 'pie' }).hole).toBe(0);
  const half = buildPie(rows, { ...base, variant: 'half' });
  expect(half.sweep).toBeCloseTo(Math.PI);
  expect(half.slices[0].a0).toBeGreaterThanOrEqual(-Math.PI / 2 - 1e-9);
  expect(half.slices[half.slices.length - 1].a1).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
  const rose = buildPie(rows, { ...base, variant: 'rose' });
  const spans = rose.slices.map((x) => x.a1 - x.a0);
  expect(Math.max(...spans) - Math.min(...spans)).toBeLessThan(1e-9);
  expect(rose.slices[0].r1).toBeGreaterThan(rose.slices[4].r1);
  expect(rose.slices[0].r1).toBe(110);
});

test('start angle rotates a donut', () => {
  const s = buildPie(rows, { ...base, start: 90, gap: 0 });
  expect(s.slices[0].a0).toBeCloseTo(Math.PI / 2);
});

test('sunburst has a ring of groups and a ring of rows, groups hide by key', () => {
  const g = [row('a', 6, 'K'), row('b', 2, 'K'), row('c', 2, 'H'), row('d', 1)];
  const s = buildPie(g, { ...base, variant: 'sunburst' });
  expect(s.groups.map((x) => x.name)).toEqual(['K', 'H', 'Other']);
  expect(s.slices.filter((x) => x.ring === 1)).toHaveLength(3);
  expect(s.slices.filter((x) => x.ring === 2)).toHaveLength(4);
  const inner = s.slices.find((x) => x.ring === 1)!;
  const outer = s.slices.find((x) => x.ring === 2)!;
  expect(outer.r0).toBeGreaterThan(inner.r1);
  const hid = buildPie(g, { ...base, variant: 'sunburst', hidden: new Set(['g:K']) });
  expect(hid.groups).toHaveLength(3);
  expect(hid.slices.filter((x) => x.ring === 2).map((x) => x.key)).toEqual(['c', 'd']);
  expect(hid.slices.find((x) => x.item.key === 'c')!.groupIndex).toBe(1);
});

test('empty rows give an empty scene', () => {
  const s = buildPie([], base);
  expect(s).toMatchObject({ items: [], slices: [], total: 0 });
  expect(buildPie([row('n', null)], base).slices).toEqual([]);
});

test('other bucket appears as a slice', () => {
  const s = buildPie(rows, { ...base, minPercent: 6 });
  expect(s.slices.map((x) => x.key)).toEqual(['a', 'b', 'c', OTHER_KEY]);
});

test('pieGeometry leaves room for outside labels and halves the height', () => {
  expect(pieGeometry('donut', true).radius).toBeLessThan(pieGeometry('donut', false).radius);
  const half = pieGeometry('half', true);
  expect(half.h).toBeLessThan(half.w);
  expect(half.cy).toBe(half.h - 14);
  expect(pieGeometry('pie', false).h).toBe(320);
});
