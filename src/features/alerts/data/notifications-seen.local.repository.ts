import { injectable } from 'inversify';
import type { INotificationsSeenRepository } from '@/features/alerts/domain/notifications-seen.repository.interface';

export const SEEN_KEY = 'housey-inbox-seen';

@injectable()
export class NotificationsSeenLocalRepository implements INotificationsSeenRepository {
  read(): string[] | null {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null');
      return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : null;
    } catch {
      return null;
    }
  }

  write(ids: readonly string[]): void {
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
    } catch {
      // private mode: the chip just pulses again next visit
    }
  }
}
