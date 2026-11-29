import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { isDay } from '@/features/maintenance/domain/maintenance-dates.utils';
import type { Reminded } from '@/features/maintenance/domain/maintenance-board.utils';
import type { IMaintenanceReminderRepository } from '@/features/maintenance/domain/maintenance-reminder.repository.interface';

export const reminderKey = (planId: number): string => `housey-maintenance-reminded.${planId}`;

@injectable()
export class MaintenanceReminderLocalRepository implements IMaintenanceReminderRepository {
  read(planId: number): Reminded {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(reminderKey(planId)) ?? 'null');
      if (isRecord(raw) && Array.isArray(raw.ids))
        return {
          day: isDay(raw.day) ? raw.day : undefined,
          ids: raw.ids.filter((v): v is string => typeof v === 'string'),
        };
    } catch {
      // Private storage: the in-memory daily guard still applies.
    }
    return { ids: [] };
  }

  write(planId: number, reminded: Reminded): void {
    try {
      localStorage.setItem(reminderKey(planId), JSON.stringify(reminded));
    } catch {
      // In-memory guard prevents repeated reminders in this visit.
    }
  }
}
