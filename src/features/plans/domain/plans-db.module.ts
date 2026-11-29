import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDatabaseTask } from '@/core/services/db/database.service.interface';
import type { IDbInfoContributor } from '@/core/services/db/info.service.interface';
import type { ISettingKeyGuard } from '@/core/services/db/settings.service.interface';
import { PlanSettingsKeyGuard } from '@/features/plans/data/plan-settings-key.guard';
import { PlansDbInfoAdapter } from '@/features/plans/data/plans-db-info.adapter';
import { PlansPurgeTask } from '@/features/plans/data/plans-purge.service';

/** What the plans feature plugs into the database service (a daily task, the plan settings key rule, the numbers of the Data panel). `container.server.ts` loads it with the core, so every route has it. */
export const PlansDbModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IDatabaseTask>(DB_TYPES.DailyTask).to(PlansPurgeTask);
  options.bind<ISettingKeyGuard>(DB_TYPES.SettingKeyGuard).to(PlanSettingsKeyGuard);
  options.bind<IDbInfoContributor>(DB_TYPES.InfoContributor).to(PlansDbInfoAdapter);
});
registerModule(PlansDbModule);
