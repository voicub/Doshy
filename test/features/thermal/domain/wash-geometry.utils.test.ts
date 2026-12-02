import { describe, expect, it } from 'vitest';
import {
  STRATIFICATION_K_PER_M,
  WASH_Y,
  stratify,
  washGeometry,
  type StratRoom,
  type WashRoom,
} from '@/features/thermal/domain/wash-geometry.utils';

const rect = { x: 1, y: 2, w: 3, h: 4 };
const room = (over: Partial<WashRoom> = {}): WashRoom => ({
  rects: [rect],
  bottom: [255, 0, 0],
  top: [0, 0, 255],
  height: 2.5,
  ...over,
});

describe('washGeometry flat', () => {
  it('makes one quad per rect: 4 vertices and 6 indices', () => {
    const g = washGeometry([room()], false);
    expect(g.positions).toHaveLength(12);
    expect(g.colors).toHaveLength(16);
    expect(Array.from(g.index)).toEqual([0, 1, 2, 0, 2, 3]);
  });

  it('lays the quad on the floor at the wash height, plan y becoming scene z', () => {
    const g = washGeometry([room()], false);
    const p = Array.from(g.positions);
    expect([p[0], p[2]]).toEqual([1, 2]);
    expect([p[3], p[5]]).toEqual([4, 2]);
    expect([p[6], p[8]]).toEqual([4, 6]);
    expect([p[9], p[11]]).toEqual([1, 6]);
    for (const k of [1, 4, 7, 10]) expect(p[k]).toBeCloseTo(WASH_Y, 6);
  });

  it('colours are linear 0..1 with full alpha, using the bottom colour', () => {
    const c = Array.from(washGeometry([room({ bottom: [255, 0, 128] })], false).colors);
    expect(c.slice(0, 4)).toEqual([1, 0, expect.closeTo(0.2158, 3), 1]);
    for (const v of c) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('offsets the indices of later quads by four vertices each', () => {
    const g = washGeometry([room({ rects: [rect, { x: 0, y: 0, w: 1, h: 1 }] })], false);
    expect(g.index).toHaveLength(12);
    expect(Array.from(g.index.slice(6))).toEqual([4, 5, 6, 4, 6, 7]);
  });

  it('skips degenerate rects and gives empty buffers for no rooms', () => {
    const g = washGeometry(
      [
        room({
          rects: [
            { x: 0, y: 0, w: 0, h: 2 },
            { x: 0, y: 0, w: 2, h: -1 },
            { x: 0, y: 0, w: NaN, h: 1 },
          ],
        }),
      ],
      false,
    );
    expect(g.positions).toHaveLength(0);
    expect(g.index).toHaveLength(0);
    expect(washGeometry([], true).positions).toHaveLength(0);
  });
});

describe('washGeometry volume', () => {
  it('makes six quads per rect', () => {
    const g = washGeometry([room()], true);
    expect(g.positions).toHaveLength(6 * 12);
    expect(g.colors).toHaveLength(6 * 16);
    expect(g.index).toHaveLength(6 * 6);
    expect(Math.max(...g.index)).toBe(23);
  });

  it('fades from a stronger floor to a softer ceiling and stays translucent', () => {
    const g = washGeometry([room()], true);
    const alpha = (v: number) => g.colors[v * 4 + 3];
    expect(alpha(0)).toBeCloseTo(0.5, 6); // floor quad
    expect(alpha(4)).toBeCloseTo(0.14, 6); // ceiling quad
    for (let v = 0; v < 24; v++) {
      expect(alpha(v)).toBeGreaterThan(0);
      expect(alpha(v)).toBeLessThan(1);
    }
  });

  it('puts the ceiling just under the room height and colours it with the top colour', () => {
    const g = washGeometry([room({ height: 3 })], true);
    expect(g.positions[4 * 3 + 1]).toBeCloseTo(2.92, 5);
    expect(g.colors[4 * 4]).toBe(0); // top red channel
    expect(g.colors[4 * 4 + 2]).toBe(1); // top blue channel, linear 1
    expect(g.colors[0]).toBe(1); // floor red
  });

  it('never makes a box thinner than 0.2 m', () => {
    const g = washGeometry([room({ height: 0.1 })], true);
    expect(g.positions[4 * 3 + 1]).toBeCloseTo(WASH_Y + 0.2, 5);
  });
});

describe('stratify', () => {
  const sq = [{ x: 0, y: 0, w: 4, h: 4 }];
  const r = (
    id: string,
    level: number,
    value: number,
    over: Partial<StratRoom> = {},
  ): StratRoom => ({
    id,
    level,
    rects: sq,
    value,
    height: 2.6,
    ...over,
  });

  it('spreads a lone room by k * height / 2 around its reading', () => {
    const s = stratify([r('a', 0, 20)]).a;
    const g = (STRATIFICATION_K_PER_M * 2.6) / 2;
    expect(s.bottom).toBeCloseTo(20 - g);
    expect(s.top).toBeCloseTo(20 + g);
  });

  it('caps the spread at 1.5 K', () => {
    const s = stratify([r('a', 0, 20, { height: 20 })]).a;
    expect(s.bottom).toBe(18.5);
    expect(s.top).toBe(21.5);
  });

  it('makes two stacked rooms meet at the mean at the slab', () => {
    const s = stratify([r('lo', 0, 19), r('hi', 1, 21)]);
    expect(s.lo.top).toBeCloseTo(20);
    expect(s.hi.bottom).toBeCloseTo(20);
    expect(s.lo.bottom).toBeCloseTo(19 - 0.65);
    expect(s.hi.top).toBeCloseTo(21 + 0.65);
  });

  it('keeps the meeting colour within 1.5 K of each reading', () => {
    const s = stratify([r('lo', 0, 10), r('hi', 1, 30)]);
    expect(s.lo.top).toBe(11.5);
    expect(s.hi.bottom).toBe(28.5);
  });

  it('does not let rooms that do not overlap interact', () => {
    const far = r('hi', 1, 30, { rects: [{ x: 20, y: 20, w: 4, h: 4 }] });
    const s = stratify([r('lo', 0, 10), far]);
    expect(s.lo.top).toBeCloseTo(10.65);
    expect(s.hi.bottom).toBeCloseTo(29.35);
  });

  it('ignores an overlap under a third of the smaller footprint and levels not adjacent', () => {
    const small = r('hi', 1, 30, { rects: [{ x: 3, y: 0, w: 4, h: 4 }] }); // overlaps 4 of 16 m2 = a quarter
    expect(stratify([r('lo', 0, 10), small]).lo.top).toBeCloseTo(10.65);
    expect(stratify([r('lo', 0, 10), r('hi', 2, 30)]).lo.top).toBeCloseTo(10.65);
  });

  it('pairs a room with the upper room it shares most with', () => {
    const half = r('half', 1, 5, { rects: [{ x: 2, y: 0, w: 4, h: 4 }] }); // shares half
    const full = r('full', 1, 21, { rects: [{ x: 0, y: 0, w: 4, h: 4 }] }); // shares all
    const s = stratify([r('lo', 0, 19), half, full]);
    expect(s.lo.top).toBeCloseTo(20);
    expect(s.full.bottom).toBeCloseTo(20);
    expect(s.half.bottom).toBeCloseTo(5 - 0.65);
  });

  it('is empty without rooms', () => {
    expect(stratify([])).toEqual({});
  });
});
