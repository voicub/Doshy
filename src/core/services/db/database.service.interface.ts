import type { DatabaseSync } from 'node:sqlite';
import type { DbScope } from './connection.utils';

export type { DbScope } from './connection.utils';

/** Housekeeping a feature does once a day on the shared database, after the backup. */
export interface IDatabaseTask {
  readonly name: string;
  run(db: DatabaseSync): void;
}

/**
 * The SQLite database, server side. Repositories ask it for the connection of the request's scope; use cases and routes only pass
 * the scope around. A request carrying the development-only `X-Housey-Test` header works on a throwaway database instead of the owner's.
 */
export interface IDatabaseService {
  /** The scope of a request: shared, or a throwaway one. Throws HttpError 400 for a bad test header. */
  scopeOf(req: Request): DbScope;
  /** The connection of a scope (the shared one when omitted). Throws HttpError 503 when it cannot be opened. */
  open(scope?: DbScope): DatabaseSync;
  /** Swaps in a validated backup file and reopens. */
  replace(upload: string): void;
  /** Closes the shared connection and stops its backup timers (the next `open` starts them again). */
  close(): void;
  file(): string;
  backupDir(): string;
  /** Size on disk of the database and its write-ahead log. */
  bytes(): number;
}
