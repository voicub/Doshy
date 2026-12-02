import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan, Room } from '@/features/plans/domain/plan.model';
import { makeItem, makeRoom, makePlan } from '@test/features/plans/domain/plan.fixture';

/** Bedroom (0..3 x 0..4) with a nook, office (3..6 x 0..4) and a garden (10..14 x 0..4, outdoor floor). */
export const bedroom = makeRoom({ id: 'a', name: 'Bedroom', x: 0, y: 0, w: 3, h: 4 });
export const nook = makeRoom({ id: 'a2', name: 'Nook', x: 0, y: 4, w: 1, h: 1, parent: 'a' });
export const office = makeRoom({ id: 'b', name: 'Office', x: 3, y: 0, w: 3, h: 4 });
export const garden = makeRoom({
  id: 'g',
  name: 'Garden',
  x: 10,
  y: 0,
  w: 4,
  h: 4,
  floor: 'grass',
});

export const houseRooms = (overrides: Partial<Record<string, Partial<Room>>> = {}): Room[] =>
  [bedroom, nook, office, garden].map((r) => ({ ...r, ...overrides[r.id] }));

export const housePlan = (overrides: Partial<Plan> = {}): Plan =>
  makePlan({ rooms: houseRooms(), ...overrides });

export const placed = (id: string, entity: string, x: number, y: number) =>
  makeItem({ id, entity, x, y });

export const state = (
  entity_id: string,
  value: string,
  attributes: HAState['attributes'] = {},
): HAState => ({ entity_id, state: value, attributes });

export const statesOf = (...s: HAState[]): Record<string, HAState> =>
  Object.fromEntries(s.map((x) => [x.entity_id, x]));
