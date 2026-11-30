import { expect, test } from 'vitest';
import {
  barLayout,
  barPath,
  slotMs,
  stackSeries,
  stackTop,
} from '@/features/lovelace/domain/lovelace-chart-stack.utils';

const p = (t: number, v: number) => ({ t, v });

test('stackSeries on a union of times stacks in order and leaves gaps as nothing', () => {
  const s = stackSeries(
    [
      { key: 'a', pts: [p(0, 1), p(10, 2), p(20, 3)] },
      { key: 'b', pts: [p(0, 10), p(20, 30)] },
    ],
    { mode: 'union', from: 0, to: 20 },
  );
  expect(s.ts).toEqual([0, 10, 20]);
  expect(s.layers[0].y0).toEqual([0, 0, 0]);
  expect(s.layers[0].y1).toEqual([1, 2, 3]);
  expect(s.layers[1].y0).toEqual([1, 2, 3]);
  expect(s.layers[1].y1).toEqual([11, 2, 33]);
  expect(s.layers[1].v).toEqual([10, null, 30]);
  expect(stackTop(s)).toBe(33);
});

test('negative values add nothing to a stack', () => {
  const s = stackSeries([{ key: 'a', pts: [p(0, -5), p(10, 4)] }], {
    mode: 'union',
    from: 0,
    to: 10,
  });
  expect(s.layers[0].y1).toEqual([0, 4]);
});

test('stackSeries on a grid interpolates series with different timestamps', () => {
  const s = stackSeries(
    [
      { key: 'a', pts: [p(0, 0), p(100, 100)] },
      { key: 'b', pts: [p(0, 10), p(50, 10), p(100, 10)] },
    ],
    { mode: 'grid', from: 0, to: 100, n: 4 },
  );
  expect(s.ts).toEqual([0, 25, 50, 75, 100]);
  expect(s.layers[0].v).toEqual([0, 25, 50, 75, 100]);
  expect(s.layers[1].y1).toEqual([10, 35, 60, 85, 110]);
});

test('a grid stack knows nothing outside a series, and caps its samples', () => {
  const s = stackSeries([{ key: 'a', pts: [p(40, 5), p(60, 5)] }], {
    mode: 'grid',
    from: 0,
    to: 100,
    n: 4,
  });
  expect(s.layers[0].v).toEqual([null, null, 5, null, null]);
  expect(
    stackSeries([{ key: 'a', pts: [p(0, 1), p(1, 1)] }], { mode: 'grid', from: 0, to: 1, n: 99999 })
      .ts,
  ).toHaveLength(241);
});

test('an empty stack is empty', () => {
  expect(stackSeries([], { mode: 'union', from: 0, to: 1 })).toEqual({ ts: [], layers: [] });
  expect(stackTop({ ts: [], layers: [] })).toBe(0);
});

test('slotMs is the usual step, or the fallback for a single bar', () => {
  expect(slotMs([0, 10, 20, 30], 99)).toBe(10);
  expect(slotMs([0, 10, 20, 100], 99)).toBe(10);
  expect(slotMs([5], 99)).toBe(99);
  expect(slotMs([], 99)).toBe(99);
});

test('barLayout shares 78% of the slot, side by side and centred', () => {
  const one = barLayout(100, 1);
  expect(one.width).toBeCloseTo(64);
  expect(one.offsets[0]).toBeCloseTo((100 - one.group) / 2);
  const three = barLayout(60, 3);
  expect(three.offsets).toHaveLength(3);
  expect(three.group).toBeLessThanOrEqual(60 * 0.78 + 1e-9);
  expect(three.offsets[1] - three.offsets[0]).toBeCloseTo(three.width + 1.5);
  expect(barLayout(100, 1, 20).width).toBe(20);
});

test('barLayout survives tiny slots and no bars', () => {
  expect(barLayout(0, 3).width).toBeGreaterThanOrEqual(1);
  expect(barLayout(10, 0).offsets).toHaveLength(1);
});

test('barPath rounds the end away from the baseline', () => {
  const up = barPath(10, 100, 20, 50, 4);
  expect(up.startsWith('M10 100V54Q10 50 14 50H26Q30 50 30 54V100Z')).toBe(true);
  const down = barPath(10, 100, 20, -50, 4);
  expect(down).toContain('V146Q10 150');
  expect(barPath(0, 10, 10, 0, 3)).toBe('');
  expect(barPath(0, 10, 0, 5, 3)).toBe('');
  expect(barPath(0, 10, 10, Number.NaN, 3)).toBe('');
});

test('barPath shrinks the radius for a tiny bar', () => {
  expect(barPath(0, 10, 10, 2, 8)).toContain('V10Z');
  expect(barPath(0, 10, 10, 2, 8)).toContain('Q0 8 2 8');
});
