// The "Add a task" / "Edit task" form: the blank draft, the checks before saving and what saving does to the plan. Pure.
import type { Plan } from '@/features/plans/domain/plan.model';
import { addTask, MAX_TASKS, patchTask, taskOf, type MaintenanceTask } from './maintenance.utils';
import type { Day } from './maintenance-dates.utils';
import { roomOfItem } from './maintenance-place.utils';

export const INVALID_TASK =
  'Enter a task name, a real date and an interval between one day and ten years.';
export const TOO_MANY_TASKS = `This plan already has ${MAX_TASKS} tasks. Remove one before adding another.`;

export const blankTask = (id: string, today: Day): MaintenanceTask => ({
  id,
  name: '',
  every: 1,
  unit: 'month',
  due: today,
  icon: 'wrench',
});

/** The draft with the chosen furniture; the room is filled from the furniture's place only when the draft has none. An unknown id clears the item. */
export function withItem(plan: Plan, draft: MaintenanceTask, itemId: string): MaintenanceTask {
  const item = plan.items.find((i) => i.id === itemId);
  return {
    ...draft,
    item: item?.id,
    room: draft.room ?? (item ? roomOfItem(plan, item.id) : undefined),
  };
}

/** The valid task to save, or what is wrong with the draft. A new task is refused once the plan holds MAX_TASKS. */
export function checkDraft(
  plan: Plan,
  draft: MaintenanceTask,
  editing: boolean,
): { task: MaintenanceTask } | { error: string } {
  const task = taskOf(draft);
  if (!task) return { error: INVALID_TASK };
  if (!editing && (plan.maintenance?.tasks?.length ?? 0) >= MAX_TASKS)
    return { error: TOO_MANY_TASKS };
  return { task };
}

/** The plan with the task added, or the task it replaces patched (fields the owner cleared are cleared). */
export function applyDraft(plan: Plan, task: MaintenanceTask, editing?: MaintenanceTask): Plan {
  return editing
    ? patchTask(plan, editing.id, {
        ...task,
        room: task.room,
        item: task.item,
        notes: task.notes,
        last: task.last,
        snooze: task.snooze,
      })
    : addTask(plan, task);
}
