import { FakeBase } from '@test/support/fake-base';
import type { Reminded } from '@/features/maintenance/domain/maintenance-board.utils';
import type { IMaintenanceReminderRepository } from '@/features/maintenance/domain/maintenance-reminder.repository.interface';

export class FakeMaintenanceReminderRepository
  extends FakeBase<keyof IMaintenanceReminderRepository>
  implements IMaintenanceReminderRepository
{
  private readonly memory = new Map<number, Reminded>();

  constructor(initial: Record<number, Reminded> = {}) {
    super();
    for (const [planId, reminded] of Object.entries(initial)) this.memory.set(Number(planId), reminded);
  }

  read(planId: number): Reminded {
    this.record('read', [planId]);
    const stored = this.memory.get(planId);
    return stored ? { day: stored.day, ids: [...stored.ids] } : { ids: [] };
  }

  write(planId: number, reminded: Reminded): void {
    this.record('write', [planId, reminded]);
    this.memory.set(planId, { day: reminded.day, ids: [...reminded.ids] });
  }
}
