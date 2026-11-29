import type { Plan } from '@/features/plans/domain/plan.model';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';

/**
 * A flat with a balcony: a 6 x 4 m living room, a 2 x 2 m balcony on its east side with two railing modules, the entrance door on the
 * south wall, a window on the north wall and an inner door (between the living room and the balcony) that no decoration may hang from.
 */
export const makeHousePlan = (overrides: Partial<Plan> = {}): Plan =>
  makePlan({
    rooms: [
      makeRoom({ id: 'living', name: 'Living room', x: 0, y: 0, w: 6, h: 4 }),
      makeRoom({ id: 'balcony', name: 'Balcony', x: 6, y: 0, w: 2, h: 2 }),
    ],
    walls: [
      makeWall({ id: 'south', a: { x: 0, y: 4 }, b: { x: 6, y: 4 } }),
      makeWall({ id: 'north', a: { x: 0, y: 0 }, b: { x: 6, y: 0 } }),
      makeWall({ id: 'inner', a: { x: 6, y: 0 }, b: { x: 6, y: 2 } }),
    ],
    openings: [
      makeOpening({ id: 'front', wallId: 'south', t: 0.5, type: 'door' }),
      makeOpening({
        id: 'view',
        wallId: 'north',
        t: 0.25,
        type: 'window',
        width: 1.4,
        sill: 0.9,
        height: 1.2,
      }),
      makeOpening({ id: 'terrace-door', wallId: 'inner', t: 0.5, type: 'door' }),
    ],
    items: [
      makeItem({ id: 'rail1', kind: 'balcony_railing', x: 8, y: 1, rot: 90, w: 2 }),
      makeItem({ id: 'rail2', kind: 'balcony_railing', x: 7, y: 2, rot: 0, w: 2 }),
      makeItem({ id: 'sofa', kind: 'ektorp', x: 2, y: 2 }),
    ],
    ...overrides,
  });
