import type { DatabaseSync } from 'node:sqlite';

export type DbCoreInfo = {
  /** database file plus write-ahead log, bytes */
  bytes: number;
  schema: number;
  settings: number;
  lastBackupAt: number | null;
  /** newest change to anything, ms */
  lastSavedAt: number | null;
};

/** A feature's part of the Data panel numbers: extra keys for the reply and the time of its newest change. */
export interface IDbInfoContributor {
  contribute(db: DatabaseSync): { info: Record<string, unknown>; changedAt: number | null };
}

export interface IDbInfoService {
  info(db: DatabaseSync): DbCoreInfo & Record<string, unknown>;
}
