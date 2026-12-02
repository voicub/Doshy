import { describe, expect, it } from 'vitest';
import { ARROW_Y, arrowGeometry } from '@/features/thermal/domain/arrow-geometry.utils';

const arrow = (x1: number, y1: number, x2: number, y2: number) => ({
  from: { x: x1, y: y1 },
  to: { x: x2, y: y2 },
});

describe('arrowGeometry', () => {
  it('makes seven vertices and three triangles per arrow', () => {
    const g = arrowGeometry([arrow(0, 0, 2, 0), arrow(0, 1, 0, 3)]);
    expect(g.positions).toHaveLength(2 * 7 * 3);
    expect(g.index).toHaveLength(2 * 9);
    expect(Array.from(g.index.slice(0, 9))).toEqual([0, 1, 2, 0, 2, 3, 4, 5, 6]);
    expect(Array.from(g.index.slice(9))).toEqual([7, 8, 9, 7, 9, 10, 11, 12, 13]);
  });

  it('drops arrows of no length', () => {
    const g = arrowGeometry([arrow(1, 1, 1, 1), arrow(0, 0, 0.01, 0), arrow(0, 0, 1, 0)]);
    expect(g.positions).toHaveLength(21);
    expect(g.index).toHaveLength(9);
    expect(arrowGeometry([]).positions).toHaveLength(0);
  });

  it('lies flat at the arrow height with the tip at the end point', () => {
    const g = arrowGeometry([arrow(0, 0, 2, 0)]);
    for (let v = 0; v < 7; v++) expect(g.positions[v * 3 + 1]).toBeCloseTo(ARROW_Y, 6);
    expect([g.positions[18], g.positions[20]]).toEqual([2, 0]);
  });

  it('points the head the way the arrow goes, whatever the direction', () => {
    const g = arrowGeometry([arrow(0, 0, 0, -3)]);
    expect(g.positions[18]).toBeCloseTo(0, 6);
    expect(g.positions[20]).toBeCloseTo(-3, 6);
    // the shaft starts at the tail, on both sides of it
    expect(Math.abs(g.positions[0] - g.positions[3])).toBeGreaterThan(0);
    expect(g.positions[2]).toBeCloseTo(0, 6);
  });

  it('shortens the shaft to nothing when the arrow is shorter than its head', () => {
    const g = arrowGeometry([arrow(0, 0, 0.1, 0)]);
    // the head base is at the tail, so the shaft ends where it starts
    expect(g.positions[6]).toBeCloseTo(g.positions[0], 6);
    expect(g.positions[18]).toBeCloseTo(0.1, 6);
  });
});
