import { describe, expect, it } from 'vitest';
import { numericSeries, stateSeries } from './series.fixture';
import {
  aggregate,
  inGap,
  lastAtOrBefore,
  readAt,
  resampleSeries,
  resolutionLabel,
  stateOf,
  timeShare,
  valueAt,
} from '@/features/time-machine/domain/series.utils';

describe('lastAtOrBefore', () => {
  it('finds the last entry at or before t, -1 before the first', () => {
    const t = [10, 20, 30];
    expect([5, 10, 15, 30, 99].map((x) => lastAtOrBefore(t, x))).toEqual([-1, 0, 0, 2, 2]);
    expect(lastAtOrBefore([], 1)).toBe(-1);
  });
});

describe('valueAt', () => {
  const s = numericSeries({ t: [1000, 2000, 3000], v: [10, 20, 30] });

  it('interpolates between buckets that are at most 1.5 steps apart', () => {
    expect(valueAt(s, 1500)).toBe(15);
    expect(valueAt(s, 2000)).toBe(20);
    expect(valueAt(s, 2750)).toBe(27.5);
  });

  it('holds the earlier value across a wider hole, for half a step, then has none', () => {
    const sparse = numericSeries({ t: [0, 1000, 5000], v: [1, 2, 3] });
    expect(valueAt(sparse, 1400)).toBe(2);
    expect(valueAt(sparse, 3000)).toBeUndefined();
    expect(valueAt(sparse, 4600)).toBeUndefined();
  });

  it('reads half a step before the first bucket and after the last, no more', () => {
    expect(valueAt(s, 500)).toBe(10);
    expect(valueAt(s, 499)).toBeUndefined();
    expect(valueAt(s, 3500)).toBe(30);
    expect(valueAt(s, 3501)).toBeUndefined();
  });

  it('has no value inside a gap, and none for an empty series', () => {
    const gapped = numericSeries({ t: [1000, 2000, 3000], v: [10, 20, 30], gaps: [[1400, 1800]] });
    expect(valueAt(gapped, 1500)).toBeUndefined();
    expect(valueAt(gapped, 1800)).toBe(18);
    expect(valueAt(numericSeries({ t: [], v: [] }), 5)).toBeUndefined();
  });
});

describe('inGap', () => {
  it('includes the start of a gap and excludes its end', () => {
    const s = numericSeries({ t: [], v: [], gaps: [[10, 20]] });
    expect([9, 10, 19, 20].map((t) => inGap(s, t))).toEqual([false, true, true, false]);
  });
});

describe('stateOf and readAt', () => {
  const st = stateSeries([100, 200], ['on', 'off']);

  it('is the last change at or before t, nothing before the first', () => {
    expect([50, 100, 150, 200, 900].map((t) => stateOf(st, t))).toEqual([
      undefined,
      'on',
      'on',
      'off',
      'off',
    ]);
  });

  it('reads either kind', () => {
    expect(readAt(st, 150)).toBe('on');
    expect(readAt(numericSeries({ t: [1000], v: [7] }), 1000)).toBe(7);
  });
});

describe('aggregate', () => {
  const s = numericSeries({ t: [500, 1500], v: [10, 20], lo: [8, 18], hi: [12, 22] });

  it('weights the buckets by the time inside the window', () => {
    expect(aggregate(s, 0, 2000)).toEqual({ mean: 15, min: 8, max: 22, coverage: 1 });
    expect(aggregate(s, 500, 1500)).toEqual({ mean: 15, min: 8, max: 22, coverage: 1 });
    expect(aggregate(s, 250, 750)).toEqual({ mean: 10, min: 8, max: 12, coverage: 1 });
  });

  it('reports how much of the window has data', () => {
    expect(aggregate(s, 0, 4000)).toMatchObject({ mean: 15, coverage: 0.5 });
  });

  it('is null for no data or an empty window', () => {
    expect(aggregate(s, 2000, 3000)).toBeNull();
    expect(aggregate(s, 1000, 1000)).toBeNull();
    expect(aggregate(s, 1000, 500)).toBeNull();
  });
});

describe('resampleSeries', () => {
  const s = numericSeries({ t: [500, 1500, 2500], v: [1, 2, 3] });

  it('cuts the window into equal parts, the last one clipped, null where there is no data', () => {
    const out = resampleSeries(s, 0, 5000, 2000);
    expect(out.map((a) => a?.mean ?? null)).toEqual([1.5, 3, null]);
    expect(out[1]?.coverage).toBe(0.5);
  });

  it('answers nothing for a width of zero or less, and stops at 5000 windows', () => {
    expect(resampleSeries(s, 0, 100, 0)).toEqual([]);
    expect(resampleSeries(s, 0, 100_000, 1)).toHaveLength(5000);
  });
});

describe('timeShare', () => {
  const st = stateSeries([0, 1000, 3000], ['on', 'off', 'on']);
  const on = (x: string) => x === 'on';

  it('is the share of the window spent in a wanted state', () => {
    expect(timeShare(st, 0, 4000, on)).toBe(0.5);
    expect(timeShare(st, 500, 4000, on)).toBeCloseTo(1500 / 3500);
  });

  it('counts the time before the first change as off', () => {
    expect(timeShare(stateSeries([1000], ['on']), 0, 2000, on)).toBe(0.5);
  });

  it('is 0 for an empty window', () => {
    expect(timeShare(st, 5, 5, on)).toBe(0);
  });
});

describe('resolutionLabel', () => {
  it('names the resolution in plain words', () => {
    expect(resolutionLabel(stateSeries([], []))).toBe('every change');
    expect(resolutionLabel(numericSeries({ t: [], v: [], stepMs: 300_000 }))).toBe(
      '5 minute averages',
    );
    expect(resolutionLabel(numericSeries({ t: [], v: [], stepMs: 10_000 }))).toBe(
      '1 minute averages',
    );
    expect(resolutionLabel(numericSeries({ t: [], v: [], stepMs: 3_600_000 }))).toBe(
      '1 hour averages',
    );
    expect(resolutionLabel(numericSeries({ t: [], v: [], stepMs: 86_400_000 }))).toBe(
      '1 day averages',
    );
  });

  it('says where an older part comes from', () => {
    const base = { t: [], v: [], stepMs: 3_600_000 };
    expect(resolutionLabel(numericSeries({ ...base, source: 'statistics' }))).toBe(
      '1 hour averages (long-term statistics)',
    );
    expect(resolutionLabel(numericSeries({ ...base, source: 'mixed' }))).toBe(
      '1 hour averages (older part from long-term statistics)',
    );
  });
});
