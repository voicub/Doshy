import { Readable } from 'node:stream';
import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import { MAX_BUNDLE_BYTES, MAX_DOC_BYTES } from '@/features/backup/domain/backup.constants';
import type { BackupEstimate, BackupPart } from '@/features/backup/domain/backup.model';
import type { IBackupRepository } from '@/features/backup/domain/backup.repository.interface';
import type { IBackupExportUseCase } from '@/features/backup/domain/backup.usecase.interface';
import { BACKUP_TYPES } from '@/features/backup/domain/backup.types';
import { bundleEntries, oversizedDocument } from '@/features/backup/domain/backup-build.utils';
import { estimateBundle } from '@/features/backup/domain/backup-estimate.utils';
import { backupFileName } from '@/features/backup/domain/backup-input.utils';
import { zipChunks, zipLength } from '@/features/backup/domain/zip-writer.utils';

const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`;

@injectable()
export class BackupExportUseCase implements IBackupExportUseCase {
  constructor(
    @inject(BACKUP_TYPES.Repository) private readonly repo: IBackupRepository,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  estimate(scope: DbScope): BackupEstimate {
    return estimateBundle(this.repo.summary(scope));
  }

  export(scope: DbScope, include: readonly BackupPart[]) {
    const now = new Date();
    const entries = bundleEntries(this.repo.snapshot(scope, include), include, {
      appVersion: process.env.NEXT_PUBLIC_DOSHY_VERSION ?? 'dev',
      createdAt: now,
    });
    const tooBig = oversizedDocument(entries);
    if (tooBig)
      throw new HttpError(413, 'too_big', `${tooBig} would be over ${mb(MAX_DOC_BYTES)}, which an import refuses. Leave out the plans, or delete saved versions you do not need.`);
    const size = zipLength(entries);
    if (size > MAX_BUNDLE_BYTES)
      throw new HttpError(413, 'too_big', `This backup would be ${mb(size)} and the biggest allowed is ${mb(MAX_BUNDLE_BYTES)}. Leave out the 3D model files or the pictures.`);
    this.logger.info(`backup export: ${include.join(',')}, ${entries.length} files, ${mb(size)}`);
    const logger = this.logger;
    async function* written() {
      try {
        yield* zipChunks(entries, now);
      } catch (e) {
        logger.error('backup export failed while writing', e);
        throw e;
      }
    }
    // Node's and the DOM's stream types do not unify; it is a plain byte stream either way. Not object mode: the stream waits for the socket between chunks.
    const stream = Readable.toWeb(Readable.from(written(), { objectMode: false })) as unknown as ReadableStream;
    return { stream, size, filename: backupFileName(now) };
  }
}
