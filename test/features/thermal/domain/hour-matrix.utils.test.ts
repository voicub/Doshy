import { describe, expect, it } from 'vitest';
import { dayLabelOf, hourMatrix } from '@/features/thermal/domain/hour-matrix.utils';
import type { Seg } from '@/features/thermal/domain/series-math.utils';

const at = (d: number, h: number, m = 0) => new Date(2026, 5, d, h, m).getTime();

describe('hourMatrix', () => {
  const end = at(10, 12);

  it('has one row per day, oldest first, with 24 cells each', () => {
    const m = hourMatrix([], end, 3);
    expect(m.days).toEqual([at(8, 0), at(9, 0), at(10, 0)]);
    expect(m.cells).toHaveLength(3);
    for (const row of m.cells) expect(row).toHaveLength(24);
    expect(m.min).toBeNull();
    expect(m.max).toBeNull();
  });

  it('is null for hours with no data and for future hours', () => {
    const segs: Seg[] = [{ t0: at(10, 0), t1: at(10, 12), v: 20 }];
    const m = hourMatrix(segs, end, 1);
    expect(m.cells[0][0]).toBe(20);
    expect(m.cells[0][11]).toBe(20);
    for (let h = 12; h < 24; h++) expect(m.cells[0][h]).toBeNull();
  });

  it('takes the time-weighted mean inside one hour', () => {
    const segs: Seg[] = [
      { t0: at(10, 3), t1: at(10, 3, 45), v: 10 },
      { t0: at(10, 3, 45), t1: at(10, 4), v: 30 },
    ];
    expect(hourMatrix(segs, end, 1).cells[0][3]).toBeCloseTo(15);
  });

  it('needs at least a quarter of the hour covered', () => {
    const under: Seg[] = [{ t0: at(10, 3), t1: at(10, 3, 14), v: 10 }];
    const enough: Seg[] = [{ t0: at(10, 3), t1: at(10, 3, 15), v: 10 }];
    expect(hourMatrix(under, end, 1).cells[0][3]).toBeNull();
    expect(hourMatrix(enough, end, 1).cells[0][3]).toBe(10);
  });

  it('tracks min and max over the cells', () => {
    const segs: Seg[] = [
      { t0: at(9, 5), t1: at(9, 6), v: 12 },
      { t0: at(10, 7), t1: at(10, 8), v: 28 },
    ];
    const m = hourMatrix(segs, end, 2);
    expect(m.min).toBe(12);
    expect(m.max).toBe(28);
    expect(m.cells[0][5]).toBe(12);
    expect(m.cells[1][7]).toBe(28);
  });

  it('counts the partial last hour against its elapsed part', () => {
    const segs: Seg[] = [{ t0: at(10, 11), t1: at(10, 11, 30), v: 5 }];
    expect(hourMatrix(segs, at(10, 11, 30), 1).cells[0][11]).toBe(5);
  });
});

describe('dayLabelOf', () => {
  it('names the weekday and day of the month', () => {
    expect(dayLabelOf(at(10, 0))).toMatch(/Wed/);
    expect(dayLabelOf(at(10, 0))).toMatch(/10/);
  });
});
