import type { Reminded } from './maintenance-board.utils';

/** What the once-a-day maintenance reminder remembers per plan (this device only). */
export interface IMaintenanceReminderRepository {
  /** What was remembered for this plan; nothing (no day, no ids) when nothing is stored, it is garbage, or storage is unavailable. */
  read(planId: number): Reminded;
  /** Remembers it. Storage that cannot be written is ignored: the in-memory guard of the visit still applies. */
  write(planId: number, reminded: Reminded): void;
}
