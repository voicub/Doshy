import { expect, test } from 'vitest';
import type { ShapeRow } from '@/features/lovelace/domain/lovelace-shape-rows.utils';
import {
  buildTreemap,
  type TreemapOptions,
} from '@/features/lovelace/domain/lovelace-shape-treemap-model.utils';

const row = (key: string, value: number | null, group?: string): ShapeRow => ({
  key,
  name: key,
  value,
  unit: 'W',
  group,
});
const o: TreemapOptions = { nested: false, width: 600, height: 300, gap: 0, header: 18 };

test('flat treemap: area share equals value share, largest first', () => {
  const m = buildTreemap([row('a', 10), row('b', 30), row('c', 60)], o);
  expect(m.total).toBe(100);
  expect(m.cells.map((c) => c.key)).toEqual(['c', 'b', 'a']);
  for (const c of m.cells) expect((c.rect.w * c.rect.h) / (600 * 300)).toBeCloseTo(c.frac, 5);
  expect(m.frames).toEqual([]);
});

test('gap shrinks every cell', () => {
  const tight = buildTreemap([row('a', 1), row('b', 1)], o);
  const gapped = buildTreemap([row('a', 1), row('b', 1)], { ...o, gap: 10 });
  expect(gapped.cells[0].rect.w).toBeLessThan(tight.cells[0].rect.w);
});

test('zero, negative and missing values are left out; empty gives nothing', () => {
  expect(buildTreemap([row('a', 0), row('b', -1), row('c', null)], o)).toEqual({
    cells: [],
    frames: [],
    total: 0,
  });
  expect(buildTreemap([], o).cells).toEqual([]);
  expect(buildTreemap([row('a', 5), row('b', 0)], o).cells).toHaveLength(1);
});

test('nested treemap groups rows into frames inside the area', () => {
  const rows = [row('a', 6, 'K'), row('b', 2, 'K'), row('c', 2, 'H'), row('d', 1)];
  const m = buildTreemap(rows, { ...o, nested: true, gap: 2 });
  expect(m.frames.map((f) => f.name)).toEqual(['K', 'H', 'Other']);
  expect(m.cells).toHaveLength(4);
  for (const f of m.frames) {
    const inside = m.cells.filter((c) => c.groupIndex === f.index);
    expect(inside.length).toBeGreaterThan(0);
    for (const c of inside) {
      expect(c.rect.x).toBeGreaterThanOrEqual(f.rect.x - 1e-6);
      expect(c.rect.x + c.rect.w).toBeLessThanOrEqual(f.rect.x + f.rect.w + 1e-6);
      expect(c.rect.y + c.rect.h).toBeLessThanOrEqual(f.rect.y + f.rect.h + 1e-6);
    }
  }
  expect(m.cells.reduce((t, c) => t + c.frac, 0)).toBeCloseTo(1);
});
