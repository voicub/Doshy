import { create } from 'zustand';
import type { Plan } from '@/features/plans/domain/plan.model';
import { isRackItem } from '@/features/racks/domain/rack-geometry.utils';

/** The rack whose delete dialog is open (`Unmount all`, `Delete all` or Cancel). Never saved. */
export const useRackDelete = create<{ id: string | null }>(() => ({ id: null }));

/** How many pieces a rack holds. */
export const heldCount = (plan: Pick<Plan, 'items'>, rackId: string): number =>
  plan.items.filter((i) => i.mount?.rack === rackId).length;

/**
 * Asked by the plan store before it removes an item: true when the item is a rack that holds equipment, in which case the dialog is opened and the removal waits for the answer.
 * A rack with nothing in it is removed at once like any piece.
 */
export function askRackDelete(plan: Pick<Plan, 'items'>, itemId: string): boolean {
  const rack = plan.items.find((i) => i.id === itemId);
  if (!rack || !isRackItem(rack) || heldCount(plan, itemId) === 0) return false;
  useRackDelete.setState({ id: itemId });
  return true;
}
