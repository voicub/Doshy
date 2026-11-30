import { expect, test } from 'vitest';
import {
  barPath,
  layoutBars,
  stacksOf,
  stackDepth,
  stackTop,
  type BucketEnergy,
  type Stack,
} from '@/features/lovelace/domain/lovelace-energy-stats-bars.utils';
import { allocateFlows } from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';

const bucket = (o: Partial<Omit<BucketEnergy, 'flows'>>): BucketEnergy => {
  const b = { gridImport: 0, gridExport: 0, solar: 0, batteryOut: 0, batteryIn: 0, ...o };
  return { ...b, flows: allocateFlows(b) };
};

test('stacked: sources above the line, what leaves below, empty parts dropped', () => {
  const [s] = stacksOf(
    'stacked',
    bucket({ gridImport: 2, solar: 5, batteryOut: 1, gridExport: 3, batteryIn: 0 }),
  );
  expect(s.pos).toEqual([
    { key: 'import', v: 2 },
    { key: 'solar', v: 5 },
    { key: 'battery', v: 1 },
  ]);
  expect(s.neg).toEqual([{ key: 'export', v: 3 }]);
  expect(stackTop(s)).toBe(8);
  expect(stackDepth(s)).toBe(3);
});

test('consumption and production are single plain bars', () => {
  const b = bucket({ gridImport: 2, solar: 5, gridExport: 3 });
  expect(stacksOf('consumption', b)).toEqual([{ pos: [{ key: 'consumption', v: 4 }], neg: [] }]);
  expect(stacksOf('production', b)).toEqual([{ pos: [{ key: 'solar', v: 5 }], neg: [] }]);
  expect(stacksOf('consumption', bucket({}))[0].pos).toEqual([]);
});

test('grouped: the supply of the home next to the solar production split into used and exported', () => {
  const [home, solar] = stacksOf('grouped', bucket({ gridImport: 1, solar: 10, gridExport: 3 }));
  expect(home.pos).toEqual([
    { key: 'solar', v: 7 },
    { key: 'import', v: 1 },
  ]);
  expect(solar.pos).toEqual([
    { key: 'solar', v: 7 },
    { key: 'export', v: 3 },
  ]);
});

const box = { x: 0, y: 0, w: 200, h: 100 };

test('layout: heights are proportional, stacks are contiguous and sit on the zero line', () => {
  const stacks: Stack[][] = [
    [
      {
        pos: [
          { key: 'import', v: 2 },
          { key: 'solar', v: 2 },
        ],
        neg: [],
      },
    ],
    [{ pos: [{ key: 'import', v: 1 }], neg: [] }],
  ];
  const l = layoutBars(stacks, box);
  expect(l.bars).toHaveLength(2);
  const [a, b] = l.bars;
  const hA = a.segments.reduce((s, x) => s + x.h, 0);
  const hB = b.segments.reduce((s, x) => s + x.h, 0);
  expect(hA / hB).toBeGreaterThan(3.5); // 4 against 1, minus the thin gap between segments
  expect(hA / hB).toBeLessThan(4.1);
  expect(a.segments[0].y + a.segments[0].h).toBeCloseTo(l.zero, 6);
  expect(a.segments[1].y + a.segments[1].h + 0.6).toBeCloseTo(a.segments[0].y, 6);
  expect(a.segments[1].round).toBe('top');
  expect(a.segments[0].round).toBe('none');
  expect(l.slots).toHaveLength(2);
  expect(a.segments[0].x).toBeGreaterThanOrEqual(l.slots[0].x);
  expect(a.segments[0].x + a.segments[0].w).toBeLessThanOrEqual(l.slots[0].x + l.slots[0].w);
});

test('layout: negative segments hang below the zero line and the domain covers both sides', () => {
  const stacks: Stack[][] = [
    [
      {
        pos: [{ key: 'solar', v: 6 }],
        neg: [
          { key: 'export', v: 3 },
          { key: 'batteryIn', v: 1 },
        ],
      },
    ],
  ];
  const l = layoutBars(stacks, box);
  const [exp, bat] = l.bars[0].segments.filter((s) => s.key === 'export' || s.key === 'batteryIn');
  expect(exp.y).toBeCloseTo(l.zero, 6);
  expect(bat.y).toBeGreaterThan(exp.y);
  expect(bat.round).toBe('bottom');
  expect(l.domain[0]).toBeLessThanOrEqual(-4);
  expect(l.domain[1]).toBeGreaterThanOrEqual(6);
  expect(l.zero).toBeGreaterThan(0);
  expect(l.zero).toBeLessThan(box.h);
});

test('layout: ticks are nice and inside the box, an empty chart still has an axis', () => {
  const l = layoutBars([[{ pos: [{ key: 'solar', v: 7.3 }], neg: [] }]], box);
  expect(l.ticks.length).toBeGreaterThanOrEqual(3);
  expect(l.ticks.every((t) => t.y >= -0.001 && t.y <= box.h + 0.001)).toBe(true);
  expect(l.ticks[0].v).toBe(0);
  const empty = layoutBars([[{ pos: [], neg: [] }], [{ pos: [], neg: [] }]], box);
  expect(empty.bars.every((b) => b.segments.length === 0)).toBe(true);
  expect(empty.ticks.length).toBeGreaterThan(1);
  expect(layoutBars([], box).slots).toEqual([]);
});

test('layout: grouped puts two bars of a bucket side by side inside its slot', () => {
  const g = (v: number): Stack[] => [
    { pos: [{ key: 'solar', v }], neg: [] },
    { pos: [{ key: 'export', v }], neg: [] },
  ];
  const l = layoutBars([g(1), g(2)], box);
  const first = l.bars.filter((b) => b.bucket === 0);
  expect(first).toHaveLength(2);
  const [a, b] = first.map((x) => x.segments[0]);
  expect(b.x).toBeGreaterThan(a.x + a.w - 0.001);
  expect(b.x + b.w).toBeLessThanOrEqual(l.slots[0].x + l.slots[0].w);
});

test('layout: bars never exceed the maximum width and always have some width', () => {
  const few = layoutBars(
    [[{ pos: [{ key: 'solar', v: 1 }], neg: [] }]],
    { x: 0, y: 0, w: 800, h: 100 },
    { maxBar: 40 },
  );
  expect(few.barWidth).toBe(40);
  const many = layoutBars(
    Array.from({ length: 400 }, () => [{ pos: [{ key: 'solar' as const, v: 1 }], neg: [] }]),
    { x: 0, y: 0, w: 100, h: 100 },
  );
  expect(many.barWidth).toBeGreaterThanOrEqual(1);
});

test('bar paths: rounded on the outer edge only, radius capped, nothing for empty shapes', () => {
  expect(barPath(0, 0, 10, 20, 4, 'none')).toBe('M0 0H10V20H0Z');
  expect(barPath(0, 0, 10, 20, 4, 'top')).toContain('Q');
  expect(barPath(0, 0, 10, 20, 4, 'top').startsWith('M0 20V4')).toBe(true);
  expect(barPath(0, 0, 10, 20, 4, 'bottom').startsWith('M0 0H10V16')).toBe(true);
  expect(barPath(0, 0, 4, 20, 99, 'top')).toContain('Q0 0 2 0'); // capped at half the width
  expect(barPath(0, 0, 0, 20, 4, 'top')).toBe('');
  expect(barPath(0, 0, 10, 0, 4, 'top')).toBe('');
});
