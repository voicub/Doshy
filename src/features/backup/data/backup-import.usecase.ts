import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { isRecord } from '@/core/utils/guards.utils';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import { MAX_BUNDLE_BYTES } from '@/features/backup/domain/backup.constants';
import type { BackupPreview, BackupResult, ImportMode } from '@/features/backup/domain/backup.model';
import type { IBackupRepository } from '@/features/backup/domain/backup.repository.interface';
import type { IBackupImportUseCase } from '@/features/backup/domain/backup.usecase.interface';
import { BACKUP_TYPES } from '@/features/backup/domain/backup.types';
import { readBundle, type OpenBundle } from '@/features/backup/domain/backup-bundle.utils';
import { planImport, previewOf } from '@/features/backup/domain/backup-merge.utils';
import { resourceProblem } from '@/features/backup/domain/backup-resources.utils';
import type { IBackupStage, StagedFile } from '@/features/backup/domain/backup-stage.service.interface';
import { peekZipEntry, readZipEntry } from '@/features/backup/domain/zip-reader.utils';

type Checked = { skip: Map<string, string>; referencedModels: string[] };

/** The file level checks of a bundle's resources: the cheap ones for every file (type for its kind, size, the start of a 3D model), and for a piece its JSON (which also names the model it uses). */
function checkResources(file: StagedFile, open: OpenBundle): Checked {
  const skip = new Map<string, string>();
  const referencedModels: string[] = [];
  for (const r of open.bundle.resources) {
    const entry = open.files.get(r.hash);
    if (!entry) continue;
    const why = resourceProblem(r, entry.size, peekZipEntry(file, entry, 16));
    if (why) {
      skip.set(r.id, `${r.name}: ${why}`);
      continue;
    }
    if (r.kind !== 'piece') continue;
    try {
      const piece: unknown = JSON.parse(Buffer.from(readZipEntry(file, entry)).toString('utf8'));
      if (!isRecord(piece) || piece.kind !== r.id) throw new Error('not a piece');
      if (isRecord(piece.model) && typeof piece.model.id === 'string') referencedModels.push(piece.model.id);
      // an optimised piece also points at the original it can be restored from
      if (isRecord(piece.optimise) && typeof piece.optimise.from === 'string') referencedModels.push(piece.optimise.from);
    } catch (e) {
      if (e instanceof HttpError) throw e;
      skip.set(r.id, `${r.name}: not a piece Doshy can read`);
    }
  }
  return { skip, referencedModels };
}

@injectable()
export class BackupImportUseCase implements IBackupImportUseCase {
  constructor(
    @inject(BACKUP_TYPES.Repository) private readonly repo: IBackupRepository,
    @inject(BACKUP_TYPES.Stage) private readonly stage: IBackupStage,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  async preview(scope: DbScope, body: ReadableStream | null): Promise<BackupPreview> {
    this.stage.sweep();
    const { id, size } = await this.stage.save(body, MAX_BUNDLE_BYTES);
    let file: StagedFile | null = null;
    try {
      file = this.stage.open(id);
      const open = readBundle(file);
      const checked = checkResources(file, open);
      const ex = this.repo.existing(scope);
      const plan = planImport(open.bundle, ex, 'add', checked.skip);
      const preview = previewOf(open.bundle, ex, plan, { referencedModels: checked.referencedModels, bytes: size, free: ex.freeBytes, stageId: id });
      preview.ignored.push(...[...checked.skip.values()].slice(0, 20).map((s) => `${s} (left out)`));
      this.logger.info(`backup preview: ${size} bytes, ${preview.plans.length} plans, ${open.bundle.resources.length} files`);
      return preview;
    } catch (e) {
      this.stage.discard(id);
      throw e;
    } finally {
      file?.close();
    }
  }

  apply(scope: DbScope, stageId: string, mode: ImportMode): BackupResult {
    this.stage.sweep();
    const file = this.stage.open(stageId);
    try {
      const open = readBundle(file);
      const checked = checkResources(file, open);
      const plan = planImport(open.bundle, this.repo.existing(scope), mode, checked.skip);
      if (plan.blockers.length) throw new HttpError(409, 'no_room', plan.blockers.join(' '));
      const result = this.repo.apply(scope, plan, (hash) => {
        const entry = open.files.get(hash);
        if (!entry) throw new HttpError(400, 'bad_bundle', 'A file listed in the bundle is missing.');
        return readZipEntry(file, entry);
      }, Date.now());
      this.logger.info(
        `backup import (${mode}): plans +${result.plans.added.length} ~${result.plans.replaced.length}, files +${result.resources.added} ~${result.resources.replaced}, mobile +${result.mobile.added.length} ~${result.mobile.replaced.length}, preferences ${result.preferences.applied}`,
      );
      this.stage.discard(stageId);
      return result;
    } finally {
      file.close();
    }
  }

  discard(stageId: string): void {
    this.stage.discard(stageId);
  }
}
