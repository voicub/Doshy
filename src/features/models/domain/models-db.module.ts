import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDbInfoContributor } from '@/core/services/db/info.service.interface';
import { ResourcesDbInfoAdapter } from '@/features/models/data/resources-db-info.adapter';

/** The numbers of the imported models for the Data panel, plugged into the database service. `container.server.ts` loads it with the core, so every route has it. */
export const ModelsDbModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IDbInfoContributor>(DB_TYPES.InfoContributor).to(ResourcesDbInfoAdapter);
});
registerModule(ModelsDbModule);
