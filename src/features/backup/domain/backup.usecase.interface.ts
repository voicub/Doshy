import type { DbScope } from '@/core/services/db/database.service.interface';
import type {
  BackupEstimate,
  BackupPart,
  BackupPreview,
  BackupResult,
  ImportMode,
} from './backup.model';

/** Export: what a bundle would weigh, and the bundle itself as a stream. Refusals are `HttpError`s. */
export interface IBackupExportUseCase {
  estimate(scope: DbScope): BackupEstimate;
  /** The zip of the chosen parts. `size` is exact (the download announces it). 413 when it would pass the biggest bundle. */
  export(
    scope: DbScope,
    include: readonly BackupPart[],
  ): { stream: ReadableStream; size: number; filename: string };
}

/** Import in two steps: upload and preview (nothing is written), then apply the uploaded bundle in a mode. */
export interface IBackupImportUseCase {
  preview(scope: DbScope, body: ReadableStream | null): Promise<BackupPreview>;
  /** Applies an uploaded bundle in one transaction (all or nothing) and removes it. */
  apply(scope: DbScope, stageId: string, mode: ImportMode): BackupResult;
  /** Forgets an uploaded bundle. */
  discard(stageId: string): void;
}
