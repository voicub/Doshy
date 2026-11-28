/** The last few entities the user picked in the entity picker (this device only). */
export interface IRecentEntitiesRepository {
  /** Newest first, at most MAX_RECENT; empty when nothing is stored or storage is unavailable. */
  load(): string[];
  /** Puts an entity at the front. Storage that cannot be written is ignored: recents are a convenience only. */
  remember(id: string): void;
}
