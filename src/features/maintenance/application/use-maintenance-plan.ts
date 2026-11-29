import type { Plan } from '@/features/plans/domain/plan.model';
import { useStore } from '@/features/plans/application/plans.store';
import { applyDraft, checkDraft } from '@/features/maintenance/domain/maintenance-draft.utils';
import type { BoardItem } from '@/features/maintenance/domain/maintenance-board.utils';
import { modelTarget } from '@/features/maintenance/domain/maintenance-place.utils';
import type { MaintenanceTask } from '@/features/maintenance/domain/maintenance.utils';

/** Brings a board item into view: its storey and room in the Live view, and the furniture selected. */
export function showOnModel(item: Pick<BoardItem, 'itemId' | 'roomId'>): void {
  const s = useStore.getState();
  const target = modelTarget(s.plan, item);
  if (target.levelId) s.setActiveLevel(target.levelId);
  s.setView('live');
  s.setFocusRoom(target.roomId);
  if (target.itemId) s.select({ type: 'item', id: target.itemId });
}

/** Saves the form: the error to show, or null once the plan holds the task (one undo step). */
export function saveTaskDraft(draft: MaintenanceTask, editing?: MaintenanceTask): string | null {
  const s = useStore.getState();
  const checked = checkDraft(s.plan, draft, editing !== undefined);
  if ('error' in checked) return checked.error;
  s.editPlan((p) => applyDraft(p, checked.task, editing));
  return null;
}

export const editMaintenance = (edit: (plan: Plan) => Plan): void =>
  useStore.getState().editPlan(edit);
export const undoMaintenance = (): void => useStore.getState().undo();
export const redoMaintenance = (): void => useStore.getState().redo();

/** The plan and the undo / redo availability the maintenance panel and its editor show. */
export function useMaintenancePlan(): { plan: Plan; undoable: boolean; redoable: boolean } {
  const plan = useStore((s) => s.plan);
  const undoable = useStore((s) => s.past.length > 0);
  const redoable = useStore((s) => s.future.length > 0);
  return { plan, undoable, redoable };
}
