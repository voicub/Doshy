import { describe, expect, it } from 'vitest';
import {
  HOUR_MS,
  insideAny,
  isOnState,
  numSegments,
  numStats,
  onSegments,
  overlapMs,
  stateAt,
  unionIntervals,
  valueAt,
} from '@/features/thermal/domain/series-math.utils';
import type { Series } from '@/features/live/domain/stats.utils';

const H = HOUR_MS;
const num = (t: number[], v: number[]): Series => ({ kind: 'num', t, v });
const state = (...c: [number, string][]): Series => ({
  kind: 'state',
  changes: c.map(([t, s]) => ({ t, s })),
});

describe('numSegments', () => {
  it('turns each sample into a step that holds until the next one, the last until the window end', () => {
    const segs = numSegments(num([0, H], [10, 20]), 0, 2 * H);
    expect(segs).toEqual([
      { t0: 0, t1: H, v: 10 },
      { t0: H, t1: 2 * H, v: 20 },
    ]);
  });

  it('clips to the window on both sides', () => {
    const segs = numSegments(num([0, 2 * H], [10, 20]), H / 2, 3 * H);
    expect(segs[0]).toEqual({ t0: H / 2, t1: 2 * H, v: 10 });
    expect(segs[1].t1).toBe(3 * H);
  });

  it('leaves out gaps (NaN) instead of holding the last reading', () => {
    const segs = numSegments(num([0, H, 2 * H], [10, NaN, 30]), 0, 3 * H);
    expect(segs.map((s) => s.v)).toEqual([10, 30]);
    expect(segs[0].t1).toBe(H);
  });

  it('stops holding a quiet sensor after maxHold', () => {
    const segs = numSegments(num([0], [10]), 0, 10 * H, 2 * H);
    expect(segs).toEqual([{ t0: 0, t1: 2 * H, v: 10 }]);
  });

  it('uses a six hour hold by default', () => {
    const segs = numSegments(num([0], [10]), 0, 10 * H);
    expect(segs[0].t1).toBe(6 * H);
  });

  it('reads a state series with numeric strings and treats unavailable as a gap', () => {
    const s = state([0, '21.5'], [H, 'unavailable'], [2 * H, '19']);
    const segs = numSegments(s, 0, 3 * H);
    expect(segs).toEqual([
      { t0: 0, t1: H, v: 21.5 },
      { t0: 2 * H, t1: 3 * H, v: 19 },
    ]);
  });

  it('returns nothing for a missing series, a window before the data, or an empty window', () => {
    expect(numSegments(undefined, 0, H)).toEqual([]);
    expect(numSegments(num([5 * H], [1]), 0, H)).toEqual([]);
    expect(numSegments(num([0], [1]), H, H)).toEqual([]);
  });
});

describe('numStats', () => {
  it('is null without data', () => {
    expect(numStats([], 0, H)).toBeNull();
    expect(numStats([{ t0: 5, t1: 5, v: 1 }], 0, H)).toBeNull();
  });

  it('weights the mean by duration and reports min, max, coverage and integral', () => {
    const st = numStats(
      [
        { t0: 0, t1: H, v: 10 },
        { t0: H, t1: 4 * H, v: 20 },
      ],
      0,
      8 * H,
    );
    expect(st).not.toBeNull();
    expect(st?.mean).toBeCloseTo(17.5);
    expect(st?.min).toBe(10);
    expect(st?.max).toBe(20);
    expect(st?.coverage).toBeCloseTo(0.5);
    expect(st?.integral).toBeCloseTo(70);
    expect(st?.below).toBeUndefined();
  });

  it('caps coverage at 1', () => {
    expect(numStats([{ t0: 0, t1: 2 * H, v: 1 }], 0, H)?.coverage).toBe(1);
  });

  it('splits covered time into below, inside and above a band', () => {
    const st = numStats(
      [
        { t0: 0, t1: H, v: 15 },
        { t0: H, t1: 3 * H, v: 21 },
        { t0: 3 * H, t1: 4 * H, v: 27 },
      ],
      0,
      4 * H,
      { lo: 20, hi: 24 },
    );
    expect(st?.below).toBeCloseTo(0.25);
    expect(st?.inside).toBeCloseTo(0.5);
    expect(st?.above).toBeCloseTo(0.25);
    expect((st?.below ?? 0) + (st?.inside ?? 0) + (st?.above ?? 0)).toBeCloseTo(1);
  });

  it('works with a one sided band', () => {
    const st = numStats([{ t0: 0, t1: H, v: 30 }], 0, H, { hi: 25 });
    expect(st?.above).toBe(1);
    expect(st?.below).toBe(0);
    expect(st?.inside).toBe(0);
  });
});

describe('isOnState', () => {
  it('knows the words that mean on, case insensitive', () => {
    for (const s of ['on', 'ON', 'open', 'home', 'detected', 'occupied', 'true', 'heat', 'heating'])
      expect(isOnState(s)).toBe(true);
    for (const s of ['off', 'closed', 'unavailable', '', 'idle']) expect(isOnState(s)).toBe(false);
  });
});

describe('onSegments', () => {
  it('is empty without a series', () => {
    expect(onSegments(undefined, 0, H)).toEqual([]);
  });

  it('finds the on stretches of a state series, clipped to the window', () => {
    const s = state([0, 'off'], [H, 'on'], [3 * H, 'off'], [5 * H, 'on']);
    expect(onSegments(s, 0, 6 * H)).toEqual([
      { start: H, end: 3 * H },
      { start: 5 * H, end: 6 * H },
    ]);
    expect(onSegments(s, 2 * H, 6 * H)[0]).toEqual({ start: 2 * H, end: 3 * H });
  });

  it('counts a numeric series above zero as on', () => {
    const s = num([0, H, 2 * H], [0, 3, 0]);
    expect(onSegments(s, 0, 3 * H)).toEqual([{ start: H, end: 2 * H }]);
  });
});

describe('unionIntervals and overlapMs', () => {
  it('merges overlapping and touching intervals and sorts them', () => {
    const u = unionIntervals([
      [
        { start: 10, end: 20 },
        { start: 0, end: 5 },
      ],
      [
        { start: 5, end: 8 },
        { start: 15, end: 30 },
      ],
    ]);
    expect(u).toEqual([
      { start: 0, end: 8 },
      { start: 10, end: 30 },
    ]);
  });

  it('does not mutate its input', () => {
    const a = [{ start: 0, end: 5 }];
    unionIntervals([a, [{ start: 3, end: 9 }]]);
    expect(a).toEqual([{ start: 0, end: 5 }]);
  });

  it('sums interval length inside the window only', () => {
    const iv = [
      { start: 0, end: 10 },
      { start: 20, end: 30 },
    ];
    expect(overlapMs(iv, 5, 25)).toBe(10);
    expect(overlapMs(iv, 40, 50)).toBe(0);
    expect(overlapMs([], 0, 10)).toBe(0);
  });
});

describe('valueAt, stateAt, insideAny', () => {
  const s = num([H, 2 * H, 3 * H], [10, NaN, 30]);

  it('gives the last sample at or before t', () => {
    expect(valueAt(s, H)).toBe(10);
    expect(valueAt(s, H + 5)).toBe(10);
  });

  it('is undefined before the first sample, on a gap, and for a missing series', () => {
    expect(valueAt(s, 0)).toBeUndefined();
    expect(valueAt(s, 2 * H + 1)).toBeUndefined();
    expect(valueAt(undefined, 0)).toBeUndefined();
  });

  it('is undefined once the sample is older than maxHold', () => {
    expect(valueAt(num([0], [5]), 3 * H, 2 * H)).toBeUndefined();
    expect(valueAt(num([0], [5]), 2 * H, 2 * H)).toBe(5);
  });

  it('reads numeric strings from a state series and respects maxHold and unavailable', () => {
    const st = state([H, '18.5'], [2 * H, 'unknown']);
    expect(valueAt(st, H + 1)).toBe(18.5);
    expect(valueAt(st, 2 * H + 1)).toBeUndefined();
    expect(valueAt(st, 0)).toBeUndefined();
    expect(valueAt(state([0, '5']), 10 * H, H)).toBeUndefined();
  });

  it('stateAt gives the state text, empty before the first change or for a numeric series', () => {
    const st = state([H, 'on'], [2 * H, 'off']);
    expect(stateAt(st, 0)).toBe('');
    expect(stateAt(st, H)).toBe('on');
    expect(stateAt(st, 3 * H)).toBe('off');
    expect(stateAt(s, 3 * H)).toBe('');
    expect(stateAt(undefined, 0)).toBe('');
  });

  it('insideAny includes the start and excludes the end', () => {
    const iv = [{ start: 10, end: 20 }];
    expect(insideAny(iv, 10)).toBe(true);
    expect(insideAny(iv, 19.9)).toBe(true);
    expect(insideAny(iv, 20)).toBe(false);
    expect(insideAny([], 5)).toBe(false);
  });
});
