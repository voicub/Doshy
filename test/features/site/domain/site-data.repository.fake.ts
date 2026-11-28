import { FakeBase } from '@test/support/fake-base';
import { CACHE_TTL_MS, PARTIAL_TTL_MS } from '@/features/site/domain/site-data.constants';
import type {
  ISiteDataCache,
  SiteDataEntry,
} from '@/features/site/domain/site-data.repository.interface';
import type { SiteData } from '@/features/site/domain/site.model';

/** In-memory cache with the real lifetimes: 30 days for a complete entry, 10 minutes for a partial one. */
export class FakeSiteDataCache extends FakeBase<keyof ISiteDataCache> implements ISiteDataCache {
  readonly entries = new Map<string, SiteDataEntry>();

  async read(key: string, now: number): Promise<SiteData | undefined> {
    await this.enter('read', [key, now]);
    const e = this.entries.get(key);
    if (!e) return undefined;
    return now - e.data.fetchedAt < (e.complete ? CACHE_TTL_MS : PARTIAL_TTL_MS)
      ? e.data
      : undefined;
  }

  async write(key: string, entry: SiteDataEntry): Promise<void> {
    await this.enter('write', [key, entry]);
    this.entries.set(key, entry);
  }
}
