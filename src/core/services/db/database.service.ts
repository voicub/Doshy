import type { DatabaseSync } from 'node:sqlite';
import { inject, injectable, multiInject, optional } from 'inversify';
import {
  SHARED_SCOPE,
  backupDir,
  closeDb,
  dbBytes,
  dbFile,
  openScope,
  registerDailyTask,
  replaceDatabase,
  scopeOfRequest,
  type DbScope,
} from './connection.utils';
import type { IDatabaseService, IDatabaseTask } from './database.service.interface';
import { DB_TYPES } from './db.types';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';

/** Wraps the node:sqlite connection (connection.utils.ts keeps it on globalThis so a dev hot reload shares it). */
@injectable()
export class DatabaseService implements IDatabaseService {
  constructor(
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
    @multiInject(DB_TYPES.DailyTask) @optional() tasks: IDatabaseTask[] = [],
  ) {
    for (const task of tasks) {
      registerDailyTask(task.name, (db) => {
        this.logger.debug(`daily task ${task.name}`);
        task.run(db);
      });
    }
  }

  scopeOf(req: Request): DbScope {
    return scopeOfRequest(req);
  }

  open(scope: DbScope = SHARED_SCOPE): DatabaseSync {
    return openScope(scope);
  }

  replace(upload: string): void {
    replaceDatabase(upload);
  }

  close(): void {
    closeDb();
  }

  file(): string {
    return dbFile();
  }

  backupDir(): string {
    return backupDir();
  }

  bytes(): number {
    return dbBytes();
  }
}
