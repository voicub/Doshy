import type { DbCoreInfo } from './info.service.interface';
import type { DbScope } from './database.service.interface';
import type { Setting } from './settings.service.interface';

/** The owner's database admin as the /api/db/{settings,info,backup} routes need it. Every failure is an HttpError. */
export interface IDatabaseAdminUseCase {
  settings(scope: DbScope): Record<string, Setting>;
  /** Sets many settings at once (all or nothing); 400 unless `body` is `{ settings: { ... } }`. Returns how many rows changed. */
  saveSettings(scope: DbScope, body: unknown): number;
  info(scope: DbScope): DbCoreInfo & Record<string, unknown>;
  /** A consistent copy of the whole database (SQLite's online backup, in steps that let requests through), streamed; the temporary copy goes away when the stream closes. */
  exportBackup(scope: DbScope): Promise<{ stream: ReadableStream; size: number }>;
  /** Replaces everything with the uploaded file after checking it; a safety copy of the current data is kept first. 400 for a test scope, 413 above `maxBytes`. */
  importBackup(
    scope: DbScope,
    body: ReadableStream | null,
    maxBytes: number,
  ): Promise<DbCoreInfo & Record<string, unknown>>;
}
