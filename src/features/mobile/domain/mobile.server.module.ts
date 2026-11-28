import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDatabaseTask } from '@/core/services/db/database.service.interface';
import { MobileDashboardsSqliteRepository } from '@/features/mobile/data/mobile-dashboards.sqlite.repository';
import { MobileDashboardsUseCase } from '@/features/mobile/data/mobile-dashboards.usecase';
import { MobilePurgeTask } from '@/features/mobile/data/mobile-purge.service';
import type { IMobileDashboardsRepository } from './mobile-dashboards.repository.interface';
import type { IMobileDashboardsUseCase } from './mobile-dashboards.usecase.interface';
import { MOBILE_TYPES } from './mobile.types';

export const MobileServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IMobileDashboardsRepository>(MOBILE_TYPES.DashboardsRepository)
    .to(MobileDashboardsSqliteRepository);
  options
    .bind<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase)
    .to(MobileDashboardsUseCase);
  options.bind<IDatabaseTask>(DB_TYPES.DailyTask).to(MobilePurgeTask);
});
