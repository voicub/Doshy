import type { SiteData } from '@/features/site/domain/site.model';

/** What the cache keeps per place: the answer and whether every part of it arrived. */
export type SiteDataEntry = { complete: boolean; data: SiteData };

/** The disk cache of GET /api/site/data answers. */
export interface ISiteDataCache {
  /** The cached answer, or undefined when there is none, it is older than its lifetime (30 days; 10 minutes when incomplete) or the file is not ours. Never throws. */
  read(key: string, now: number): Promise<SiteData | undefined>;
  /** Writes the entry atomically and keeps the folder to the newest 200 files. */
  write(key: string, entry: SiteDataEntry): Promise<void>;
}
