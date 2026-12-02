// The rooms an opening serves and whether it faces the outside, looking only at the opening's own storey. `openingRooms` (src/features/plans/domain/openings.utils.ts) looks at
// every room of the plan, so in a house whose floors stand over each other a window of the upper floor would be handed to the room below it and an upper window over a
// larger ground floor would count as an inner one. Pure.
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { openingRooms } from '@/features/plans/domain/openings.utils';
import type { Opening, Plan, Room } from '@/features/plans/domain/plan.model';

export function servedOnLevel(plan: Plan, o: Opening): { rooms: Room[]; exterior: boolean } {
  const level = levelIdOf(plan, o);
  return openingRooms(
    { ...plan, rooms: plan.rooms.filter((r) => levelIdOf(plan, r) === level) },
    o,
  );
}
