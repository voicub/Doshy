import { describe, expect, it } from 'vitest';
import { b, bounds, cy, raise } from '@/features/catalog/domain/part-kit.utils';
import type { Def } from '@/features/catalog/domain/catalog.utils';

describe('part kit', () => {
  it('measures the box around the parts', () => {
    expect(bounds([b(1, 0.5, 2, 2, 1, 4, '#fff'), b(-1, 1, 0, 2, 2, 2, '#fff')])).toMatchObject({
      x0: -2,
      x1: 2,
      y0: 0,
      y1: 2,
      z0: -1,
      z1: 4,
    });
  });

  it('counts a tilted part with its tilt', () => {
    const turned = {
      ...b(0, 0, 0, 2, 2, 2, '#fff'),
      r: [0, Math.PI / 4, 0] as [number, number, number],
    };
    expect(bounds([turned]).x1).toBeCloseTo(Math.SQRT2);
  });

  it('builds a cylinder as a part whose size is diameter and height', () => {
    expect(cy(0, 1, 0, 0.4, 2, '#000')).toMatchObject({ shape: 'cyl', s: [0.4, 2, 0.4] });
  });

  it('raises every part of a piece and keeps its footprint', () => {
    const def: Def = {
      label: 'x',
      brand: 'Generic',
      cat: 'Decor',
      w: 1,
      d: 1,
      h: 1,
      parts: [b(0, 0.5, 0, 1, 1, 1, '#fff')],
    };
    const up = raise(def, 0.25);
    expect(up.parts[0].p[1]).toBeCloseTo(0.75);
    expect([up.w, up.d]).toEqual([1, 1]);
  });
});
