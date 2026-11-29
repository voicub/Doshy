import { describe, expect, it } from 'vitest';
import { rngOf } from '@/core/utils/math-util.utils';
import { PAINTERS, SIZE, type TexKind } from '@/features/garden/domain/texture-painters.utils';
import { FLOORS, WALLS } from '@/features/polyhaven/domain/materials.utils';

type Call = [number, number, number, number, string];

/** A canvas context that records its rectangles. */
function recorder() {
  const calls: Call[] = [];
  let fillStyle = '';
  const g = {
    set fillStyle(v: string) {
      fillStyle = v;
    },
    get fillStyle() {
      return fillStyle;
    },
    fillRect: (x: number, y: number, w: number, h: number) => calls.push([x, y, w, h, fillStyle]),
  };
  return { g: g as unknown as CanvasRenderingContext2D, calls };
}

const paint = (kind: TexKind) => {
  const { g, calls } = recorder();
  PAINTERS[kind](g, rngOf(kind.length * 7919));
  return calls;
};

describe('texture painters', () => {
  it('has a painter for every floor and wall material', () => {
    for (const kind of [...Object.keys(FLOORS), ...Object.keys(WALLS)])
      expect(PAINTERS[kind as TexKind], kind).toBeTypeOf('function');
  });

  it('draws something for every kind, with the same seed giving the same picture', () => {
    for (const kind of Object.keys(PAINTERS) as TexKind[]) {
      const first = paint(kind);
      expect(first.length, kind).toBeGreaterThan(0);
      expect(paint(kind), kind).toEqual(first);
    }
  });

  it('draws in neutral greys so the tint does the colour, and starts inside the tile', () => {
    for (const kind of Object.keys(PAINTERS) as TexKind[])
      for (const [x, y, , , style] of paint(kind)) {
        expect(style, kind).toMatch(/^rgb\((\d+),\1,\1\)$/);
        expect(x, kind).toBeGreaterThanOrEqual(-SIZE);
        expect(x, kind).toBeLessThan(SIZE * 2);
        expect(y, kind).toBeGreaterThanOrEqual(-SIZE);
        expect(y, kind).toBeLessThan(SIZE * 2);
      }
  });
});
