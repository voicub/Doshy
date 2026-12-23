import type { HAState } from './ha-state.model';
import { PLACEABLE_DOMAINS, entitiesOfRoom, type HaArea } from './ha-areas.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { entitiesOfItem } from '@/features/racks/domain/rack-consumers.utils';

export type LinkProgress = {
  total: number;
  linked: number;
  /** Unlinked device ids: room order first (plan order), then entity id; devices without a room come last. */
  unlinked: string[];
  next: string | null;
  done: boolean;
};

/** How many controllable devices (the ones devicePlacements marks) some plan item already links through `item.entity`. */
export function linkProgress(
  plan: Plan,
  states: Record<string, HAState>,
  entityArea: Record<string, string | null>,
  areas: HaArea[],
): LinkProgress {
  const placeable = Object.keys(states)
    .filter((id) => PLACEABLE_DOMAINS.includes(id.split('.')[0]))
    .sort();
  const linkedIds = new Set(plan.items.flatMap(entitiesOfItem));
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const room of plan.rooms.filter((r) => !r.parent)) {
    const inRoom = new Set(entitiesOfRoom(plan, room, entityArea, states, areas));
    for (const id of placeable) {
      if (inRoom.has(id) && !seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  }
  for (const id of placeable) if (!seen.has(id)) ordered.push(id);
  const unlinked = ordered.filter((id) => !linkedIds.has(id));
  return {
    total: placeable.length,
    linked: placeable.length - unlinked.length,
    unlinked,
    next: unlinked[0] ?? null,
    done: placeable.length > 0 && unlinked.length === 0,
  };
}
