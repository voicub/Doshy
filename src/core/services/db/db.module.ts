import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { DatabaseAdminUseCase } from './database-admin.usecase';
import type { IDatabaseAdminUseCase } from './database-admin.usecase.interface';
import { DatabaseService } from './database.service';
import type { IDatabaseService } from './database.service.interface';
import { DB_TYPES } from './db.types';
import { DbInfoService } from './info.service';
import type { IDbInfoService } from './info.service.interface';
import { SettingsService } from './settings.service';
import type { ISettingsService } from './settings.service.interface';

export const DBModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IDatabaseService>(DB_TYPES.DatabaseService).to(DatabaseService);
  options.bind<ISettingsService>(DB_TYPES.SettingsService).to(SettingsService);
  options.bind<IDbInfoService>(DB_TYPES.InfoService).to(DbInfoService);
  options.bind<IDatabaseAdminUseCase>(DB_TYPES.AdminUseCase).to(DatabaseAdminUseCase);
});
registerModule(DBModule);
