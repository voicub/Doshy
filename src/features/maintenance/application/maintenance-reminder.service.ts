import type { Notification } from '@/features/alerts/domain/notification.model';
import {
  reminder,
  type Board,
  type Reminded,
} from '@/features/maintenance/domain/maintenance-board.utils';
import type { Day } from '@/features/maintenance/domain/maintenance-dates.utils';
import type { IMaintenanceReminderRepository } from '@/features/maintenance/domain/maintenance-reminder.repository.interface';

export const BOARD_TICK_MS = 60_000;

/** The slice of the document the clock needs (the real one satisfies it; tests pass an EventTarget). */
export type ClockDocument = Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'>;

/** Calls `onTick` every minute and when the tab becomes visible again, never while it is hidden. Returns the stop function. */
export function watchClock(onTick: () => void, doc: ClockDocument = document): () => void {
  const tick = () => {
    if (!doc.hidden) onTick();
  };
  const timer = setInterval(tick, BOARD_TICK_MS);
  doc.addEventListener('visibilitychange', tick);
  return () => {
    clearInterval(timer);
    doc.removeEventListener('visibilitychange', tick);
  };
}

/** Where a reminder is posted: the inbox toast. A toast that is already up keeps its turn. */
export type ReminderInbox = { hasToast: () => boolean; post: (toast: Notification) => void };

export type ReminderRun = { planId: number; board: Board; today: Day; now: number };

/**
 * The once-a-day reminder of one run of the clock: remembers what was due (in memory for this visit and in the repository),
 * and posts the toast when something new became due and none was posted today. An unrelated toast keeps its turn: nothing
 * is remembered, so the next minute tries again instead of losing the daily reminder.
 */
export function remindDue(
  repository: IMaintenanceReminderRepository,
  memories: Map<number, Reminded>,
  inbox: ReminderInbox,
  { planId, board, today, now }: ReminderRun,
): void {
  if (inbox.hasToast()) return;
  const previous = memories.get(planId) ?? repository.read(planId);
  const result = reminder(
    previous,
    board.items.filter((i) => i.section === 'now'),
    today,
  );
  memories.set(planId, result.next);
  repository.write(planId, result.next);
  if (result.toast)
    inbox.post({
      ...result.toast,
      id: `maintenance:${planId}:${today}`,
      created_at: new Date(now).toISOString(),
    });
}
