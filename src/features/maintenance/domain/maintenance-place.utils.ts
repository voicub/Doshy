// Where a maintenance item sits on the plan: the room of a piece of furniture, and what "Show on the model" has to select. Pure.
import { elevationOf, levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { roomIdAt } from '@/features/plans/domain/rooms.utils';
import type { BoardItem } from './maintenance-board.utils';

/** The room (an alcove counts as its host) that lies under a piece of furniture; undefined when the item is gone or stands outside every room. */
export function roomOfItem(plan: Plan, itemId: string): string | undefined {
  const item = plan.items.find((i) => i.id === itemId);
  return item
    ? roomIdAt(plan, item.x, item.y, elevationOf(plan, levelIdOf(plan, item)))
    : undefined;
}

export type ModelTarget = {
  /** The storey to show; absent when neither the item nor the room exists any more. */
  levelId?: string;
  roomId: string | null;
  itemId?: string;
};

/** What to bring into view for a board item: its furniture (and the room under it), else its room. */
export function modelTarget(plan: Plan, item: Pick<BoardItem, 'itemId' | 'roomId'>): ModelTarget {
  const linked = plan.items.find((i) => i.id === item.itemId);
  const roomId = item.roomId ?? (linked ? roomOfItem(plan, linked.id) : null);
  const room = plan.rooms.find((r) => r.id === roomId);
  const place = linked ?? room;
  return {
    ...(place ? { levelId: levelIdOf(plan, place) } : {}),
    roomId: roomId ?? null,
    ...(linked ? { itemId: linked.id } : {}),
  };
}
