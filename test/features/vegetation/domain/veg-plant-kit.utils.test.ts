import { describe, expect, it } from 'vitest';
import { Mesh, type Level } from '@/features/vegetation/domain/veg-builder.utils';
import {
  along,
  cnt,
  curve,
  dirOf,
  fresh,
  lt,
  outOf,
  solid,
  type Ctx,
} from '@/features/vegetation/domain/veg-plant-kit.utils';
import { rngOf, type V3 } from '@/core/utils/math-util.utils';

const ctx = (level: Level, q = 1): Ctx => ({ m: new Mesh(), rng: rngOf(1), q, level });

describe('cnt', () => {
  it('grows with the foliage level and shrinks for far copies, never below one', () => {
    expect(cnt(ctx(0), 10)).toBe(10);
    expect(cnt(ctx(3), 10)).toBe(32);
    expect(cnt(ctx(0, 0.3), 10)).toBe(5);
    expect(cnt(ctx(0, 0), 1)).toBe(1);
  });
});

describe('curve and along', () => {
  const base: V3 = [0, 0, 0];
  const top: V3 = [0, 2, 0];

  it('runs from the base to the top in n steps and bulges toward the bulge vector', () => {
    const pts = curve(base, top, [1, 0, 0], 4);
    expect(pts).toHaveLength(5);
    expect(pts[0]).toEqual(base);
    expect(pts[4]).toEqual(top);
    expect(pts[2][0]).toBeCloseTo(0.5, 12); // half the control offset at the middle
  });

  it('finds the point and direction at a fraction of a straight line', () => {
    const [p, d] = along(curve(base, top, [0, 0, 0], 4), 0.5);
    expect(p[1]).toBeCloseTo(1, 12);
    expect(d[1]).toBeCloseTo(1, 12);
    const [end] = along([base, top], 5); // clamped just short of the end
    expect(end[1]).toBeGreaterThan(1.99);
  });
});

describe('directions', () => {
  it('points outward on the ground plane for a yaw, and up for a right angle of elevation', () => {
    expect(outOf(0)).toEqual([1, 0, 0]);
    const up = dirOf(0.7, Math.PI / 2);
    expect(up[0]).toBeCloseTo(0, 12);
    expect(up[1]).toBeCloseTo(1, 12);
    const flat = dirOf(Math.PI / 2, 0);
    expect(flat[0]).toBeCloseTo(0, 12);
    expect(flat[2]).toBeCloseTo(1, 12);
  });
});

describe('tones', () => {
  it('lifts a leaf colour for the grey leaf texture and leaves a solid one linear', () => {
    expect(lt('#ffffff')[0]).toBeCloseTo(1.7, 12);
    expect(lt('#ffffff', 0.5)[0]).toBeCloseTo(0.85, 12);
    expect(solid('#ffffff')).toEqual([1, 1, 1]);
  });

  it('makes new growth lighter and a touch yellower', () => {
    const old = fresh([0.5, 0.5, 0.5], 0);
    const young = fresh([0.5, 0.5, 0.5], 1);
    expect(old).toEqual([0.5, 0.5, 0.5]);
    expect(young[0]).toBeGreaterThan(young[2]);
    expect(young[1]).toBeGreaterThan(old[1]);
  });
});
