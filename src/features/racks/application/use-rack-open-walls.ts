import { useStore } from '@/features/plans/application/plans.store';
import { wallBlocksRack } from '@/features/racks/domain/rack-wall.utils';
import { useRackUi } from './rack-ui.store';

/** Is this wall in the way of the rack that is open (so the wall is lowered for as long as the rack is open)? One boolean per wall: only a wall whose answer flips renders. */
export function useRackLowersWall(wallId: string): boolean {
  const open = useRackUi((s) => s.open);
  const face = useRackUi((s) => s.face);
  return useStore((s) => {
    if (!open || s.view !== 'live') return false;
    const rack = s.plan.items.find((i) => i.id === open);
    const wall = rack && s.plan.walls.find((w) => w.id === wallId);
    return !!rack && !!wall && wallBlocksRack(wall, rack, face);
  });
}
