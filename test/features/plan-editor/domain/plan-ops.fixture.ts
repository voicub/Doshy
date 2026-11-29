import { withDefaultLevels } from '@/features/plan-editor/domain/plan-ops-levels.utils';
import type { Item, Plan, Room, Wall } from '@/features/plans/domain/plan.model';

export const wall = (id: string, x1: number, y1: number, x2: number, y2: number): Wall => ({
  id,
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 },
  style: 'plaster',
});
export const room = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra: Partial<Room> = {},
): Room => ({ id, name: id, x, y, w, h, color: '#fff', floor: 'wood', ...extra });
export const item = (id: string, x: number, y: number): Item => ({
  id,
  kind: 'k',
  x,
  y,
  rot: 0,
  w: 1,
  d: 1,
  h: 1,
});

// two rooms side by side: A interior 0..3 x 0..3, B interior 3.12..6.12 x 0..3; walls on the centrelines 0.06 outside each interior
export function twoRooms(): Plan {
  return {
    rooms: [room('A', 0, 0, 3, 3), room('B', 3.12, 0, 3, 3)],
    walls: [
      wall('An', -0.06, -0.06, 3.06, -0.06),
      wall('Aw', -0.06, -0.06, -0.06, 3.06),
      wall('As', -0.06, 3.06, 3.06, 3.06),
      wall('mid', 3.06, -0.06, 3.06, 3.06),
      wall('Bn', 3.06, -0.06, 6.18, -0.06),
      wall('Be', 6.18, -0.06, 6.18, 3.06),
      wall('Bs', 3.06, 3.06, 6.18, 3.06),
    ],
    openings: [
      { id: 'd', wallId: 'Aw', t: 0.5, width: 0.9, type: 'door', sill: 0, height: 2.1 },
      { id: 'w', wallId: 'Be', t: 0.5, width: 1, type: 'window', sill: 0.9, height: 1.2 },
    ],
    items: [item('a1', 1, 1), item('b1', 4.5, 1.5)],
  };
}

export const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};

export const twoStoreys = (): Plan => {
  const on = (level: string) => ({ level });
  return withDefaultLevels({
    rooms: [room('A0', 0, 0, 3, 3, on('L0')), room('A1', 0, 0, 3, 3, on('L1'))],
    walls: [
      wall('w0', -0.06, -0.06, 3.06, -0.06),
      wall('w0s', -0.06, 3.06, 3.06, 3.06),
      wall('w1', -0.06, -0.06, 3.06, -0.06),
      wall('w1s', -0.06, 3.06, 3.06, 3.06),
    ].map((w, i) => ({ ...w, level: i < 2 ? 'L0' : 'L1' })),
    openings: [
      {
        id: 'o0',
        wallId: 'w0',
        t: 0.5,
        width: 1,
        type: 'window',
        sill: 0.9,
        height: 1.2,
        level: 'L0',
      },
      {
        id: 'o1',
        wallId: 'w1',
        t: 0.5,
        width: 1,
        type: 'window',
        sill: 0.9,
        height: 1.2,
        level: 'L1',
      },
    ],
    items: [
      { ...item('i0', 1, 1), level: 'L0' },
      { ...item('i1', 1, 1), level: 'L1' },
    ],
    levels: [
      { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
      { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
    ],
  });
};
