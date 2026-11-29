import { useMeasureSettings } from '@/features/measure/application/measure-settings.store';
import { roomPerimeter } from '@/features/measure/domain/measure.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

/**
 * What "Show room areas" adds to a room's label: the way round, as "14.20 m around", on a line of its own under the size, for a room that is not an extension (the host's number counts its extensions,
 * like its area does). Nothing, "", when the switch is off or for an extension.
 */
export function useRoomAround(): (plan: Plan, room: Room) => string {
  const on = useMeasureSettings((s) => s.roomAreas);
  return (plan, room) =>
    on && !room.parent ? `${roomPerimeter(plan, room).toFixed(2)} m around` : '';
}
