import { describe, expect, it } from 'vitest';
import { toStepSeries, toStepSeriesMap } from '@/features/thermal/domain/series-adapter.utils';
import { numSegments } from '@/features/thermal/domain/series-math.utils';
import type { EntitySeries } from '@/features/time-machine/domain/series.model';

const STEP = 1000;
const numeric = (centres: number[], v: number[], lo = v, hi = v): EntitySeries => ({
  kind: 'numeric',
  source: 'history',
  stepMs: STEP,
  t: centres,
  v,
  lo,
  hi,
  gaps: [],
});

describe('toStepSeries', () => {
  it('is undefined for a missing series', () => {
    expect(toStepSeries(undefined)).toBeUndefined();
  });

  it('passes a state series through as changes', () => {
    const s: EntitySeries = { kind: 'state', source: 'history', t: [1, 5], s: ['on', 'off'] };
    expect(toStepSeries(s)).toEqual({
      kind: 'state',
      changes: [
        { t: 1, s: 'on' },
        { t: 5, s: 'off' },
      ],
    });
  });

  it('gives an empty numeric series no steps', () => {
    expect(toStepSeries(numeric([], []))).toEqual({ kind: 'num', t: [], v: [] });
  });

  it('turns contiguous buckets into steps from their start and closes the last with a NaN step', () => {
    const r = toStepSeries(numeric([500, 1500], [10, 20]));
    expect(r).toEqual({ kind: 'num', t: [0, 1000, 2000], v: [10, 20, NaN] });
  });

  it('puts a NaN step in a hole between buckets', () => {
    const r = toStepSeries(numeric([500, 3500], [10, 20]));
    expect(r?.kind).toBe('num');
    if (r?.kind !== 'num') return;
    expect(r.t).toEqual([0, 1000, 3000, 4000]);
    expect(r.v[0]).toBe(10);
    expect(r.v[1]).toBeNaN();
    expect(r.v[2]).toBe(20);
    expect(r.v[3]).toBeNaN();
  });

  it('picks the lowest or highest reading of a bucket', () => {
    const s = numeric([500, 1500], [10, 20], [8, 15], [12, 25]);
    expect(toStepSeries(s, 'lo')).toMatchObject({ v: [8, 15, NaN] });
    expect(toStepSeries(s, 'hi')).toMatchObject({ v: [12, 25, NaN] });
  });

  it('round trips with numSegments: a hole is never filled, contiguous buckets leave none', () => {
    const holed = toStepSeries(numeric([500, 3500], [10, 20]));
    const segs = numSegments(holed, 0, 4000, Infinity);
    expect(segs).toEqual([
      { t0: 0, t1: 1000, v: 10 },
      { t0: 3000, t1: 4000, v: 20 },
    ]);
    const solid = toStepSeries(numeric([500, 1500, 2500], [1, 2, 3]));
    const all = numSegments(solid, 0, 3000, Infinity);
    expect(all.map((g) => [g.t0, g.t1])).toEqual([
      [0, 1000],
      [1000, 2000],
      [2000, 3000],
    ]);
  });
});

describe('toStepSeriesMap', () => {
  it('converts every entry and keeps the keys', () => {
    const m = toStepSeriesMap({
      'sensor.a': numeric([500], [1]),
      'light.b': { kind: 'state', source: 'history', t: [0], s: ['on'] },
    });
    expect(Object.keys(m)).toEqual(['sensor.a', 'light.b']);
    expect(m['sensor.a']?.kind).toBe('num');
    expect(m['light.b']?.kind).toBe('state');
  });
});
