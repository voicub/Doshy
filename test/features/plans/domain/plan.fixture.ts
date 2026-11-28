import type { Item, Opening, Plan, Room, Wall } from '@/features/plans/domain/plan.model';

/** A 4 m wall along the x axis on the ground level. */
export const makeWall = (overrides: Partial<Wall> = {}): Wall => ({
  id: 'w1',
  a: { x: 0, y: 0 },
  b: { x: 4, y: 0 },
  style: 'plaster',
  ...overrides,
});

/** A 4 x 3 m room with a wooden floor. */
export const makeRoom = (overrides: Partial<Room> = {}): Room => ({
  id: 'r1',
  name: 'Room 1',
  x: 0,
  y: 0,
  w: 4,
  h: 3,
  color: '#c8a27a',
  floor: 'wood',
  ...overrides,
});

/** A door in the middle of a wall; point `wallId` at a wall of the same plan. */
export const makeOpening = (overrides: Partial<Opening> = {}): Opening => ({
  id: 'o1',
  wallId: 'w1',
  t: 0.5,
  width: 0.9,
  type: 'door',
  sill: 0,
  height: 2.05,
  ...overrides,
});

/** A small free-standing piece: the sizes are the item's own, not the catalogue's. */
export const makeItem = (overrides: Partial<Item> = {}): Item => ({
  id: 'i1',
  kind: 'ektorp',
  x: 1,
  y: 1,
  rot: 0,
  w: 2,
  d: 0.9,
  h: 0.8,
  ...overrides,
});

/** An empty plan (no levels: the first storey is implied). Pass lists to fill it. */
export const makePlan = (overrides: Partial<Plan> = {}): Plan => ({
  walls: [],
  openings: [],
  rooms: [],
  items: [],
  ...overrides,
});
