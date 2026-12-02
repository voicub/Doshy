import type { MWall, Measured } from '@/features/floor-import/domain/floor-import.model';
import type { Pt } from '@/features/plans/domain/plan.model';

export const seg = (x1: number, y1: number, x2: number, y2: number): MWall => ({
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 },
});

/** The outline of a rectangle as four walls, clockwise from the top left. */
export const box = (x: number, y: number, w: number, h: number): MWall[] => [
  seg(x, y, x + w, y),
  seg(x + w, y, x + w, y + h),
  seg(x + w, y + h, x, y + h),
  seg(x, y + h, x, y),
];

/** A flat 10 m x 6 m in metres: a 6 x 6 living room and two 4 x 3 rooms on the right, split by wall pieces drawn as separate lines, with a door and a window. */
export const flat = (): Measured => ({
  walls: [
    ...box(0, 0, 10, 6),
    seg(6, 0, 6, 6), // living room | the two rooms
    seg(6, 3, 10, 3), // the two rooms apart
  ],
  openings: [
    { at: { x: 6, y: 1.5 }, width: 0.9, type: 'door', angle: Math.PI / 2 },
    { at: { x: 3, y: 0 }, width: 1.2, type: 'window' },
  ],
  rooms: [],
  objects: [],
});

/** Every wall of `walls` drawn as two parallel lines `thick` apart, the way a CAD drawing shows thick walls (the centre line stays where it was). Axis-aligned walls only. */
export function doubled(walls: MWall[], thick: number): MWall[] {
  return walls.flatMap((w) => {
    const horizontal = w.a.y === w.b.y;
    const h = thick / 2;
    const shift = (p: Pt, d: number): Pt =>
      horizontal ? { x: p.x, y: p.y + d } : { x: p.x + d, y: p.y };
    return [
      { a: shift(w.a, -h), b: shift(w.b, -h) },
      { a: shift(w.a, h), b: shift(w.b, h) },
    ];
  });
}
