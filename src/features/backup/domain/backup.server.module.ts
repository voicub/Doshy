import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/plans/domain/plans.server.module';
import '@/features/models/domain/models.server.module';
import '@/features/mobile/domain/mobile.server.module';
import { BackupExportUseCase } from '@/features/backup/data/backup-export.usecase';
import { BackupImportUseCase } from '@/features/backup/data/backup-import.usecase';
import { BackupStage } from '@/features/backup/data/backup-stage.service';
import { BackupSqliteRepository } from '@/features/backup/data/backup.sqlite.repository';
import type { IBackupRepository } from './backup.repository.interface';
import type { IBackupExportUseCase, IBackupImportUseCase } from './backup.usecase.interface';
import { BACKUP_TYPES } from './backup.types';
import type { IBackupStage } from './backup-stage.service.interface';

export const BackupServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IBackupRepository>(BACKUP_TYPES.Repository).to(BackupSqliteRepository);
  options.bind<IBackupStage>(BACKUP_TYPES.Stage).to(BackupStage);
  options.bind<IBackupExportUseCase>(BACKUP_TYPES.ExportUseCase).to(BackupExportUseCase);
  options.bind<IBackupImportUseCase>(BACKUP_TYPES.ImportUseCase).to(BackupImportUseCase);
});
registerModule(BackupServerModule);
