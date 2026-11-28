import { injectable } from 'inversify';
import { MAX_RECENT, pushRecent } from '@/features/devices/domain/entity-suggest.utils';
import type { IRecentEntitiesRepository } from '@/features/devices/domain/recent-entities.repository.interface';

export const RECENT_ENTITIES_KEY = 'housey-recent-entities';

@injectable()
export class RecentEntitiesLocalRepository implements IRecentEntitiesRepository {
  load(): string[] {
    try {
      const v: unknown = JSON.parse(localStorage.getItem(RECENT_ENTITIES_KEY) ?? '[]');
      return Array.isArray(v)
        ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT)
        : [];
    } catch {
      return [];
    }
  }

  remember(id: string): void {
    try {
      localStorage.setItem(RECENT_ENTITIES_KEY, JSON.stringify(pushRecent(this.load(), id)));
    } catch {
      // private mode / full storage: recents are a convenience only
    }
  }
}
