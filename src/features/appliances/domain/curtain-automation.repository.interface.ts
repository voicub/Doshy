import type { DbScope } from '@/core/services/db/database.service.interface';
import type { CurtainAutoStore } from './curtain-automation.model';

/** What the dawn rule remembers per curtain and the last thing it did, kept in the settings row `curtain-automation` of the database of `scope`. */
export interface ICurtainAutomationRepository {
  /** The stored row; empty when there is none or it is damaged (the rule then starts fresh, which never acts by itself). */
  load(scope: DbScope): CurtainAutoStore;
  /** Writes the store for the curtains in `keep` only, with every text kept short. Throws when the database cannot be written. */
  save(scope: DbScope, store: CurtainAutoStore, keep: string[]): void;
}
