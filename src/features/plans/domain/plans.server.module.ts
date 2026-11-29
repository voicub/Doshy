import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDatabaseTask } from '@/core/services/db/database.service.interface';
import type { IDbInfoContributor } from '@/core/services/db/info.service.interface';
import type { ISettingKeyGuard } from '@/core/services/db/settings.service.interface';
import { PlanSettingsKeyGuard } from '@/features/plans/data/plan-settings-key.guard';
import { PlansDbInfoAdapter } from '@/features/plans/data/plans-db-info.adapter';
import { DashboardsSqliteRepository } from '@/features/plans/data/dashboards.sqlite.repository';
import { PlansPurgeTask } from '@/features/plans/data/plans-purge.service';
import { PlansSqliteRepository } from '@/features/plans/data/plans.sqlite.repository';
import { PlansUseCase } from '@/features/plans/data/plans.usecase';
import type { IDashboardsRepository } from './dashboards.repository.interface';
import type { IPlansRepository } from './plans.repository.interface';
import type { IPlansUseCase } from './plans.usecase.interface';
import { PLANS_TYPES } from './plans.types';

export const PlansServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IDashboardsRepository>(PLANS_TYPES.DashboardsRepository)
    .to(DashboardsSqliteRepository);
  options.bind<IPlansRepository>(PLANS_TYPES.PlansRepository).to(PlansSqliteRepository);
  options.bind<IPlansUseCase>(PLANS_TYPES.PlansUseCase).to(PlansUseCase);
  options.bind<IDatabaseTask>(DB_TYPES.DailyTask).to(PlansPurgeTask);
  options.bind<ISettingKeyGuard>(DB_TYPES.SettingKeyGuard).to(PlanSettingsKeyGuard);
  options.bind<IDbInfoContributor>(DB_TYPES.InfoContributor).to(PlansDbInfoAdapter);
});
