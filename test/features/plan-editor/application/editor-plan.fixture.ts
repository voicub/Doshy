import type { Plan } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan, makeRoom, makeWall } from '@test/features/plans/domain/plan.fixture';

/** A ground floor with a 4 x 3 m room and one wall along its south edge (thickness 12 cm), a grass area in the garden, and a pillar. */
export const makePaintPlan = (): Plan =>
  makePlan({
    walls: [makeWall({ id: 'w1', a: { x: 0, y: 5 }, b: { x: 4, y: 5 } })],
    rooms: [makeRoom({ id: 'r1', x: 0, y: 0, w: 4, h: 3, floor: 'wood', color: '#c8a27a' })],
    items: [makeItem({ id: 'pillar', kind: 'column', x: 8, y: 8, w: 0.4, d: 0.4, h: 2.7 })],
    ground: [{ id: 'g1', x: 10, y: 10, w: 4, h: 4, kind: 'grass' }],
  });

/** Two storeys: a wall on each, the upper one far to the east. */
export const makeTwoLevelPlan = (): Plan =>
  makePlan({
    levels: [
      { id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78 },
      { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
    ],
    walls: [
      makeWall({ id: 'low', level: 'L0', a: { x: 0, y: 0 }, b: { x: 4, y: 0 } }),
      makeWall({ id: 'high', level: 'L1', a: { x: 10, y: 0 }, b: { x: 12, y: 0 } }),
    ],
  });
