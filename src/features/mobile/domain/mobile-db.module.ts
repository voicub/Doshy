import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDatabaseTask } from '@/core/services/db/database.service.interface';
import { MobilePurgeTask } from '@/features/mobile/data/mobile-purge.service';

/** The daily purge of the mobile dashboards, plugged into the database service. `container.server.ts` loads it with the core, so every route has it. */
export const MobileDbModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IDatabaseTask>(DB_TYPES.DailyTask).to(MobilePurgeTask);
});
registerModule(MobileDbModule);
