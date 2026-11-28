import { injectable } from 'inversify';
import type { IMdiCacheRepository } from '@/features/mdi-icons/domain/mdi-cache.repository.interface';
import { EMPTY_CACHE, readCache, type MdiCache } from '@/features/mdi-icons/domain/mdi.utils';

const CACHE_KEY = 'housey-mdi-cache';

/** The icons kept for next time: a bounded cache in localStorage (`housey-mdi-cache`), re-checked entry by entry when it is read. */
@injectable()
export class MdiCacheRepository implements IMdiCacheRepository {
  read(): MdiCache {
    try {
      return readCache(localStorage.getItem(CACHE_KEY));
    } catch {
      return EMPTY_CACHE; // storage blocked
    }
  }

  write(cache: MdiCache): void {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      // storage full or blocked: the icons still show for this visit
    }
  }
}
