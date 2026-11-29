import { describe, expect, it } from 'vitest';
import { CELL, type Grid } from '@/features/ambient/domain/vacuum-grid.utils';
import {
  findPath,
  makeRoute,
  pointAt,
  segmentAt,
} from '@/features/ambient/domain/vacuum-search.utils';

function gridOf(rows: string[]): Grid {
  const ny = rows.length;
  const nx = rows[0].length;
  const free = new Uint8Array(nx * ny);
  rows.forEach((row, j) => [...row].forEach((ch, i) => (free[j * nx + i] = ch === '.' ? 1 : 0)));
  return {
    x0: 0,
    y0: 0,
    nx,
    ny,
    free,
    walk: free.slice(),
    raw: new Uint8Array(nx * ny),
    door: new Uint8Array(nx * ny),
  };
}
const at = (i: number, j: number) => ({ x: (i + 0.5) * CELL, y: (j + 0.5) * CELL });

describe('findPath', () => {
  it('goes straight over open floor', () => {
    const g = gridOf(['.........', '.........', '.........']);
    const path = findPath(g, at(0, 1), at(8, 1));
    expect(path).not.toBeNull();
    expect(path![0]).toEqual(at(0, 1));
    expect(path![path!.length - 1]).toEqual(at(8, 1));
    expect(makeRoute(path!).len).toBeCloseTo(8 * CELL, 6);
  });

  it('walks around a wall through the gap', () => {
    const g = gridOf(['....#....', '....#....', '.........']);
    const path = findPath(g, at(0, 0), at(8, 0));
    expect(path).not.toBeNull();
    const route = makeRoute(path!);
    expect(route.len).toBeGreaterThan(8 * CELL);
    // every sampled point of the way is on free floor
    for (let s = 0; s <= route.len; s += CELL / 4) {
      const p = pointAt(route, s);
      const i = Math.floor(p.x / CELL);
      const j = Math.floor(p.y / CELL);
      expect(g.free[j * g.nx + i]).toBe(1);
    }
  });

  it('is null when the target is walled off', () => {
    const g = gridOf(['..#..', '..#..', '..#..']);
    expect(findPath(g, at(0, 1), at(4, 1))).toBeNull();
  });
});

describe('routes', () => {
  const route = makeRoute([
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 3, y: 0 },
    { x: 3, y: 4 },
  ]);

  it('drops repeated points and sums the lengths', () => {
    expect(route.pts).toHaveLength(3);
    expect(route.cum).toEqual([0, 3, 7]);
    expect(route.len).toBe(7);
  });

  it('finds the segment of a distance', () => {
    expect(segmentAt(route, 0)).toBe(0);
    expect(segmentAt(route, 2.9)).toBe(0);
    expect(segmentAt(route, 3.1)).toBe(1);
  });

  it('gives the position and heading at a distance, clamped to the ends', () => {
    expect(pointAt(route, 1.5)).toMatchObject({ x: 1.5, y: 0, hx: 1, hy: 0 });
    expect(pointAt(route, 5)).toMatchObject({ x: 3, y: 2, hx: 0, hy: 1 });
    expect(pointAt(route, 99)).toMatchObject({ x: 3, y: 4 });
    expect(pointAt(route, -5)).toMatchObject({ x: 0, y: 0 });
  });

  it('an empty or one point route stays put', () => {
    expect(pointAt(makeRoute([]), 1)).toEqual({ x: 0, y: 0, hx: 1, hy: 0 });
    expect(pointAt(makeRoute([{ x: 2, y: 3 }]), 1)).toEqual({ x: 2, y: 3, hx: 1, hy: 0 });
  });
});
