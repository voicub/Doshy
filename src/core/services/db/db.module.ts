import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { DatabaseService } from './database.service';
import type { IDatabaseService } from './database.service.interface';
import { DB_TYPES } from './db.types';

export const DBModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IDatabaseService>(DB_TYPES.DatabaseService).to(DatabaseService);
});
