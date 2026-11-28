import type { MdiCache } from './mdi.utils';

/** The browser's bounded memory of icons, kept on this device so they show offline. Whatever is read is re-checked entry by entry. */
export interface IMdiCacheRepository {
  /** The saved icons, or an empty cache when there are none or the storage is blocked. */
  read(): MdiCache;
  /** Saves the cache. A full or blocked storage is not an error: the icons still show for this visit. */
  write(cache: MdiCache): void;
}
