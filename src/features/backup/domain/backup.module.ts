import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { BackupHttpRepository } from '@/features/backup/data/backup.http.repository';
import type { IBackupClient } from './backup.http.repository.interface';
import { BACKUP_TYPES } from './backup.types';

export const BackupModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IBackupClient>(BACKUP_TYPES.Client).to(BackupHttpRepository);
});
registerModule(BackupModule);
