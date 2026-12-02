import { describe, expect, it } from 'vitest';
import {
  findFaces,
  inRing,
  ringToRects,
} from '@/features/floor-import/domain/measured-rooms.utils';
import { flat, seg, box } from '@test/features/floor-import/domain/floor-import.fixture';

const area = (r: { w: number; h: number }[]) => r.reduce((s, x) => s + x.w * x.h, 0);

describe('findFaces', () => {
  it('finds the three rooms of the flat, split where walls meet', () => {
    const faces = findFaces(flat().walls) ?? [];
    expect(faces).toHaveLength(3);
    const areas = faces.map((f) => Math.round(area(ringToRects(f) ?? [])));
    expect(areas).toEqual([36, 12, 12]);
  });

  it('ignores a wall stub that closes nothing', () => {
    expect(findFaces([...box(0, 0, 4, 3), seg(4, 1, 6, 1)])).toHaveLength(1);
  });

  it('finds no room in an open set of walls', () => {
    expect(findFaces([seg(0, 0, 4, 0), seg(4, 0, 4, 3), seg(4, 3, 0, 3)])).toEqual([]);
  });

  it('closes a corner that overshoots by a few centimetres', () => {
    const faces = findFaces([
      seg(0, 0, 4.02, 0),
      seg(4, -0.02, 4, 3),
      seg(4.02, 3, 0, 3),
      seg(0, 3.02, 0, -0.02),
    ]);
    expect(faces).toHaveLength(1);
  });

  it('skips loops under a square metre and gives up on huge drawings', () => {
    expect(findFaces(box(0, 0, 0.5, 0.5))).toEqual([]);
    expect(findFaces(Array.from({ length: 3001 }, () => seg(0, 0, 1, 1)))).toBeNull();
  });
});

describe('ringToRects', () => {
  const L = [
    { x: 0, y: 0 },
    { x: 6, y: 0 },
    { x: 6, y: 3 },
    { x: 3, y: 3 },
    { x: 3, y: 6 },
    { x: 0, y: 6 },
  ];

  it('cuts an L into two rectangles, the biggest first, covering it exactly', () => {
    const rects = ringToRects(L) ?? [];
    expect(rects).toHaveLength(2);
    expect(area(rects)).toBeCloseTo(27, 6);
    expect(rects[0].w * rects[0].h).toBeGreaterThanOrEqual(rects[1].w * rects[1].h);
  });

  it('gives a slanted room its bounding box when it nearly fills it, else nothing', () => {
    const nearly = [
      { x: 0, y: 0 },
      { x: 5, y: 0.2 },
      { x: 5, y: 4 },
      { x: 0, y: 3.8 },
    ];
    expect(ringToRects(nearly)).toHaveLength(1);
    const triangle = [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 0, y: 5 },
    ];
    expect(ringToRects(triangle)).toBeNull();
  });

  it('tests a point against a ring', () => {
    expect(inRing({ x: 1, y: 1 }, L)).toBe(true);
    expect(inRing({ x: 5, y: 5 }, L)).toBe(false);
  });
});
