import type { DatabaseSync } from 'node:sqlite';

export type Setting = { value: unknown; updatedAt: number };

/** A feature's rule for which setting keys may be written; throws an HttpError to refuse one. Runs inside the write's transaction. */
export interface ISettingKeyGuard {
  check(db: DatabaseSync, key: string): void;
}

export interface ISettingsService {
  /** Every setting in one query (the dashboard asks once on boot). */
  get(db: DatabaseSync): Record<string, Setting>;
  /** Set many keys in one transaction (all or nothing); returns how many rows changed. */
  set(db: DatabaseSync, entries: unknown, now?: number): number;
}
