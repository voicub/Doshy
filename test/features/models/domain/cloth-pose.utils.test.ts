import { describe, expect, it } from 'vitest';
import {
  BUNCH,
  detectGather,
  gatherX,
  pleatsOf,
  sideOf,
  spanAt,
} from '@/features/models/domain/cloth-pose.utils';

describe('gather maths', () => {
  it('leaves the cloth as imported at 0 and bunches it to a fifth at 100 %', () => {
    for (const side of ['left', 'right', 'both', 'centre'] as const)
      for (const u of [0, 0.25, 0.5, 0.9, 1]) expect(gatherX(u, 0, side)).toBeCloseTo(u, 9);
    expect(spanAt(1)).toBeCloseTo(1 - BUNCH, 9);
    expect(spanAt(2)).toBeCloseTo(1 - BUNCH, 9);
    expect(spanAt(-1)).toBe(1);
  });

  it('gathers toward the chosen side and keeps that edge tied', () => {
    expect(gatherX(0, 1, 'left')).toBe(0);
    expect(gatherX(1, 1, 'left')).toBeCloseTo(1 - BUNCH, 9);
    expect(gatherX(1, 1, 'right')).toBe(1);
    expect(gatherX(0, 1, 'right')).toBeCloseTo(BUNCH, 9);
    expect(gatherX(0.5, 1, 'centre')).toBe(0.5);
    expect(gatherX(0, 1, 'centre')).toBeCloseTo(0.5 - 0.5 * (1 - BUNCH), 9);
  });

  it('a pair gathers each half toward its own edge and leaves the middle open', () => {
    expect(gatherX(0, 1, 'both')).toBe(0);
    expect(gatherX(1, 1, 'both')).toBe(1);
    expect(gatherX(0.5, 1, 'both')).toBeCloseTo(0.5 * (1 - BUNCH), 9);
    expect(gatherX(0.55, 1, 'both')).toBeGreaterThan(0.8);
  });

  it('is monotone for every side and openness', () => {
    for (const side of ['left', 'right', 'centre'] as const)
      for (const o of [0, 0.3, 0.7, 1])
        for (let i = 1; i <= 20; i++)
          expect(gatherX(i / 20, o, side)).toBeGreaterThan(gatherX((i - 1) / 20, o, side));
  });

  it('folds grow as the cloth gathers and are flat when it is drawn', () => {
    expect(pleatsOf(2, 0).depth).toBe(0);
    expect(pleatsOf(2, 0.5).depth).toBeGreaterThan(0);
    expect(pleatsOf(2, 1).depth).toBeGreaterThan(pleatsOf(2, 0.5).depth);
    expect(pleatsOf(2, 1).depth).toBeLessThanOrEqual(0.12);
    expect(pleatsOf(0.1, 1).folds).toBe(1);
  });
});

describe('automatic gather', () => {
  const ramp = (from: number, to: number, n = 200) =>
    Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
  it('reads a gap in the middle as a pair', () => {
    expect(detectGather([...ramp(0, 0.4), ...ramp(0.6, 1)])).toBe('both');
  });
  it('sends a sheet toward the edge its cloth is nearer to, a centred one left', () => {
    expect(detectGather(ramp(0, 1))).toBe('left');
    expect(detectGather(ramp(0.5, 1))).toBe('right');
    expect(detectGather(ramp(0, 0.5))).toBe('left');
    expect(detectGather([])).toBe('left');
  });
  it('uses a named side as it is', () => {
    expect(sideOf('right', ramp(0, 0.5))).toBe('right');
    expect(sideOf('auto', ramp(0.5, 1))).toBe('right');
  });
});
