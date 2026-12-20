import { isLightEntity } from '@/features/devices/domain/entity-class.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { isOn } from '@/features/devices/domain/light.utils';
import { elevationOf, levelIdOf } from './levels.utils';
import { roomGroup } from '@/features/plan-editor/domain/plan-ops-scope.utils';
import type { Item, Plan, Room } from './plan.model';

export type RoomSummary = {
  id: string;
  name: string;
  items: number;
  lights: { total: number; on: number; entities: string[] };
  temp?: { value: string; unit: string };
};

const inside = (room: Room, x: number, y: number) =>
  x >= room.x && x <= room.x + room.w && y >= room.y && y <= room.y + room.h;

/** Furniture whose centre lies in the room or one of its alcoves, on its level. */
export const roomItems = (plan: Plan, room: Room): Item[] => {
  const group = roomGroup(plan, room);
  const level = levelIdOf(plan, room);
  return plan.items.filter(
    (i) => levelIdOf(plan, i) === level && group.some((r) => inside(r, i.x, i.y)),
  );
};

const itemsIn = roomItems;

/** A light entity: a `light.*`, a smart `switch.*` driving a fixture that has a catalog light, or a switch whose name says light. A switch that says fan stays a fan even on a light fixture (src/features/devices/domain/entity-class.utils.ts). */
export const lightOf = (i: Item, states?: Record<string, HAState>): string | undefined =>
  i.entity && isLightEntity(i.entity, states?.[i.entity], i.kind) ? i.entity : undefined;

/** Light entities linked to furniture in the room (alcoves included). `states` gives the friendly names that tell a fan from a light. */
export function roomLightEntities(
  plan: Plan,
  room: Room,
  states?: Record<string, HAState>,
): string[] {
  return [...new Set(itemsIn(plan, room).flatMap((i) => lightOf(i, states) ?? []))];
}

/** What a room contains, for HUD lists and chips. Furniture counts by its centre point. */
export function roomSummary(plan: Plan, states: Record<string, HAState>, room: Room): RoomSummary {
  const entities = roomLightEntities(plan, room, states);
  const t = room.tempEntity ? states[room.tempEntity] : undefined;
  return {
    id: room.id,
    name: room.name,
    items: itemsIn(plan, room).length,
    lights: {
      total: entities.length,
      on: entities.filter((id) => isOn(states[id])).length,
      entities,
    },
    temp: t ? { value: t.state, unit: t.attributes.unit_of_measurement ?? '' } : undefined,
  };
}

/** The room (an alcove counts as its host) whose floor lies under a world point `y` metres up, on the highest storey at or below it; undefined outside every room. */
export function roomIdAt(plan: Plan, x: number, z: number, y: number): string | undefined {
  let best: Room | undefined;
  let bestLv = -Infinity;
  for (const r of plan.rooms) {
    if (!inside(r, x, z)) continue;
    const lv = elevationOf(plan, levelIdOf(plan, r));
    if (lv > y + 0.05 || lv < bestLv || (lv === bestLv && best && r.w * r.h >= best.w * best.h))
      continue;
    best = r;
    bestLv = lv;
  }
  return best && (best.parent ?? best.id);
}
