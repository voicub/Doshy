import type { DbScope } from '@/core/services/db/database.service.interface';
import type {
  BackupPart,
  BackupResult,
  BundleDashboard,
  BundleMobile,
  BundlePlan,
  BundleResource,
} from './backup.model';
import type { Existing, ImportPlan } from './backup-merge.utils';

/** A stored file of the library: its details, and the contents read on demand (one file at a time: they can be 25 MB). */
export type SnapshotResource = { info: BundleResource; read: () => Uint8Array };

/** The parts of the library a bundle is made from, read in one synchronous pass so they agree with each other. */
export type Snapshot = {
  dashboards: BundleDashboard[];
  plans: BundlePlan[];
  mobile: BundleMobile[];
  /** the whitelisted preferences only */
  settings: Record<string, unknown>;
  resources: SnapshotResource[];
};

/** Sizes only (no plan or file is read): what an estimate is made from. */
export type LibrarySummary = {
  plans: { bytes: number; versionBytes: number[]; thumb: boolean }[];
  mobile: { cards: number }[];
  preferences: { count: number; bytes: number };
  resources: { kind: string; hash: string; size: number }[];
};

/**
 * What the backup feature needs from the database. It goes through the other features' repositories (plans, resources, mobile dashboards) and the settings
 * service, so every rule they enforce (limits, names, file checks) holds for an import too. Every method works on the database of `scope`.
 */
export interface IBackupRepository {
  summary(scope: DbScope): LibrarySummary;
  /** The library as a bundle holds it. Only the named parts are read. */
  snapshot(scope: DbScope, include: readonly BackupPart[]): Snapshot;
  /** What a merge needs to know about this database. */
  existing(scope: DbScope): Existing;
  /**
   * Writes an import plan in ONE transaction (synchronous, so nothing else runs on the connection meanwhile): all of it or nothing. `readFile` gives the contents of a
   * stored file by its hash; the contents are checked against the hash. Refusals are `HttpError`s and leave the database as it was.
   */
  apply(
    scope: DbScope,
    plan: ImportPlan,
    readFile: (hash: string) => Uint8Array,
    now?: number,
  ): BackupResult;
}
