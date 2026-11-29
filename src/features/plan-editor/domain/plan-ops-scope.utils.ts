import { levelIdOf, planOfLevel } from '@/features/plans/domain/levels.utils';
import type { Plan, Pt, Room } from '@/features/plans/domain/plan.model';

/**
 * Run a plan operation on one level only: it sees just that level's walls, openings, rooms and items, and whatever it
 * returns replaces them, so nothing on another level can be moved, split or collided with.
 */
function onLevelOnly(plan: Plan, levelId: string, fn: (levelPlan: Plan) => Plan): Plan {
  const sub = planOfLevel(plan, levelId);
  const out = fn(sub);
  if (out === sub) return plan;
  const elsewhere = <T extends { level?: string }>(list: T[]) =>
    list.filter((e) => levelIdOf(plan, e) !== levelId);
  return {
    ...plan,
    walls: [...elsewhere(plan.walls), ...out.walls],
    openings: [...elsewhere(plan.openings), ...out.openings],
    rooms: [...elsewhere(plan.rooms), ...out.rooms],
    items: [...elsewhere(plan.items), ...out.items],
  };
}

/** Run an operation on the level of the given room (unchanged plan when the room does not exist). */
export function onRoomLevel(plan: Plan, roomId: string, fn: (levelPlan: Plan) => Plan): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  return room ? onLevelOnly(plan, levelIdOf(plan, room), fn) : plan;
}

export const inside = (r: Room, p: Pt, pad = 0) =>
  p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

/** A room plus the parts (alcoves) that belong to it. */
export const roomGroup = (plan: Plan, room: Room): Room[] => [
  room,
  ...plan.rooms.filter((r) => r.parent === room.id),
];
