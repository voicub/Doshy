import { expect, test } from 'vitest';
import {
  arcPath,
  drawable,
  explodeVector,
  fitsInside,
  labelAnchor,
  layoutSlices,
  mergeOther,
  polar,
  roseRadius,
  sortItems,
  sunburstLayout,
  TAU,
} from '@/features/lovelace/domain/lovelace-shape-pie.utils';

const v = (...values: number[]) => values.map((value, i) => ({ value, key: `k${i}` }));

test('sortItems sorts stably and leaves none alone', () => {
  expect(sortItems(v(1, 3, 2), 'desc').map((i) => i.value)).toEqual([3, 2, 1]);
  expect(sortItems(v(1, 3, 2), 'asc').map((i) => i.value)).toEqual([1, 2, 3]);
  expect(sortItems(v(2, 2, 1), 'desc').map((i) => i.key)).toEqual(['k0', 'k1', 'k2']);
  const given = v(1, 3, 2);
  expect(sortItems(given, 'none')).toEqual(given);
  expect(sortItems(given, 'none')).not.toBe(given);
  expect(sortItems([], 'desc')).toEqual([]);
});

test('drawable accepts only positive finite numbers', () => {
  expect([1, 0, -1, Number.NaN, Infinity, null, undefined].map((x) => drawable(x))).toEqual([
    true,
    false,
    false,
    false,
    false,
    false,
    false,
  ]);
});

test('mergeOther by percent and by top N, keeping order', () => {
  const items = v(50, 30, 10, 5, 3, 2);
  const byPct = mergeOther(items, { minPercent: 6 });
  expect(byPct.merged.map((i) => i.value)).toEqual([5, 3, 2]);
  expect(byPct.kept.map((i) => i.value)).toEqual([50, 30, 10]);
  const byTop = mergeOther(items, { top: 3 });
  expect(byTop.merged.map((i) => i.value)).toEqual([5, 3, 2]);
  const both = mergeOther(items, { top: 5, minPercent: 4 });
  expect(both.merged.map((i) => i.value)).toEqual([3, 2]);
});

test('mergeOther never merges a lone item and ignores off options', () => {
  expect(mergeOther(v(90, 8, 2), { minPercent: 5 }).merged).toHaveLength(0);
  expect(mergeOther(v(90, 8, 2), {})).toEqual({ kept: v(90, 8, 2), merged: [] });
  expect(mergeOther(v(5, 5), { top: 0 }).merged).toHaveLength(0);
  expect(mergeOther([], { top: 2 })).toEqual({ kept: [], merged: [] });
});

test('mergeOther keeps items without a size where they are', () => {
  const r = mergeOther(v(0, 10, 10, 1, 1), { minPercent: 20 });
  expect(r.merged.map((i) => i.value)).toEqual([1, 1]);
  expect(r.kept.map((i) => i.value)).toEqual([0, 10, 10]);
});

test('layoutSlices covers the sweep and shares by value', () => {
  const s = layoutSlices([1, 1, 2]);
  expect(s).toHaveLength(3);
  expect(s[0].a0).toBe(0);
  expect(s[2].a1).toBeCloseTo(TAU);
  expect(s[2].frac).toBe(0.5);
  expect(s[1].mid).toBeCloseTo(Math.PI * 0.75);
});

test('layoutSlices handles start, half sweep, gaps, zero, negative, NaN and empty', () => {
  const half = layoutSlices([1, 1], { start: -Math.PI / 2, sweep: Math.PI });
  expect(half[0].a0).toBeCloseTo(-Math.PI / 2);
  expect(half[1].a1).toBeCloseTo(Math.PI / 2);
  const gap = layoutSlices([1, 1], { gap: 0.2 });
  expect(gap[0].a1 - gap[0].a0).toBeCloseTo(Math.PI - 0.2);
  expect(layoutSlices([5], { gap: 1 })[0].a1 - layoutSlices([5], { gap: 1 })[0].a0).toBeCloseTo(
    TAU,
  );
  expect(layoutSlices([])).toEqual([]);
  expect(layoutSlices([0, 0])).toEqual([]);
  const odd = layoutSlices([2, -1, Number.NaN, 2]);
  expect(odd.map((x) => x.frac)).toEqual([0.5, 0, 0, 0.5]);
  expect(layoutSlices([1, 1], { sweep: 100 })[1].a1).toBeCloseTo(TAU);
  const tiny = layoutSlices([1000, 1], { gap: 5 });
  expect(tiny[1].a1).toBeGreaterThanOrEqual(tiny[1].a0);
});

test('polar puts 0 at the top, clockwise', () => {
  expect(polar(0, 0, 10, 0).y).toBeCloseTo(-10);
  expect(polar(0, 0, 10, Math.PI / 2).x).toBeCloseTo(10);
  expect(polar(0, 0, 10, Math.PI).y).toBeCloseTo(10);
});

test('arcPath draws a ring sector, a wedge, a full ring and nothing for no span', () => {
  expect(arcPath(0, 0, 50, 100, 0, 1)).toMatch(/^M.*A100 100 0 0 1.*L.*A50 50 0 0 0.*Z$/);
  expect(arcPath(0, 0, 0, 100, 0, 1)).toMatch(/L0 0Z$/);
  expect(arcPath(0, 0, 50, 100, 0, 4)).toContain('A100 100 0 1 1');
  const ring = arcPath(0, 0, 50, 100, 0, TAU);
  expect(ring.match(/M/g)).toHaveLength(2);
  expect(arcPath(0, 0, 0, 100, 0, TAU).match(/M/g)).toHaveLength(1);
  expect(arcPath(0, 0, 50, 100, 1, 1)).toBe('');
  expect(arcPath(0, 0, 50, 100, 2, 1)).toBe('');
});

test('arcPath insets by the corner and shrinks it on thin rings', () => {
  const a = arcPath(0, 0, 50, 100, 0, 1, 4);
  expect(a).toContain('A96 96');
  expect(a).toContain('A54 54');
  expect(arcPath(0, 0, 50, 52, 0, 1, 10)).toContain('A51.5 51.5');
  expect(arcPath(0, 0, 50, 100, 0.001, 0.002, 10)).toBe('');
  expect(arcPath(0, 0, 50, 50, 0, 1)).toBe('');
});

test('roseRadius grows with the value, by area or radius, never below the floor', () => {
  expect(roseRadius(100, 100, 20, 120)).toBe(120);
  expect(roseRadius(25, 100, 20, 120, 'area')).toBeCloseTo(70);
  expect(roseRadius(25, 100, 20, 120, 'radius')).toBeCloseTo(45);
  expect(roseRadius(0.001, 100, 20, 120)).toBeCloseTo(32);
  expect(roseRadius(0, 100, 20, 120)).toBe(20);
  expect(roseRadius(5, 0, 20, 120)).toBe(20);
  expect(roseRadius(500, 100, 20, 120)).toBe(120);
});

test('explodeVector, labelAnchor, fitsInside', () => {
  expect(explodeVector(0, 10)).toEqual({ dx: 0, dy: -10 });
  expect(explodeVector(Math.PI / 2, 10).dx).toBe(10);
  expect(labelAnchor(Math.PI / 2)).toBe('start');
  expect(labelAnchor(-Math.PI / 2)).toBe('end');
  expect(labelAnchor(0)).toBe('middle');
  expect(fitsInside(0, 1, 50, 40)).toBe(true);
  expect(fitsInside(0, 0.1, 50, 40)).toBe(false);
});

test('sunburstLayout nests rows inside their group angle and sums to the total', () => {
  const rows = [
    { key: 'a', group: 'Kitchen', value: 6 },
    { key: 'b', group: 'Kitchen', value: 2 },
    { key: 'c', group: 'Hall', value: 2 },
    { key: 'd', value: 0 },
    { key: 'e', group: '  ', value: 2 },
  ];
  const s = sunburstLayout(rows);
  expect(s.groups.map((g) => g.group)).toEqual(['Kitchen', 'Hall', 'Other']);
  expect(s.groups[0].frac).toBeCloseTo(8 / 12);
  expect(s.leaves.map((l) => l.key)).toEqual(['a', 'b', 'c', 'e']);
  const k = s.groups[0];
  for (const l of s.leaves.filter((x) => x.group === 'Kitchen')) {
    expect(l.a0).toBeGreaterThanOrEqual(k.a0 - 1e-9);
    expect(l.a1).toBeLessThanOrEqual(k.a1 + 1e-9);
  }
  expect(s.leaves.reduce((t, l) => t + l.frac, 0)).toBeCloseTo(1);
});

test('sunburstLayout orders groups, handles empty and one group', () => {
  expect(sunburstLayout([])).toEqual({ groups: [], leaves: [] });
  const asc = sunburstLayout(
    [
      { key: 'a', group: 'A', value: 5 },
      { key: 'b', group: 'B', value: 1 },
    ],
    { order: 'asc' },
  );
  expect(asc.groups.map((g) => g.group)).toEqual(['B', 'A']);
  const one = sunburstLayout([{ key: 'a', group: 'A', value: 5 }]);
  expect(one.groups[0].a1 - one.groups[0].a0).toBeCloseTo(TAU);
});
