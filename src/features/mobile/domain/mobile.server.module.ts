import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/plans/domain/plans.server.module';
import { MobileDashboardsSqliteRepository } from '@/features/mobile/data/mobile-dashboards.sqlite.repository';
import { MobileDashboardsUseCase } from '@/features/mobile/data/mobile-dashboards.usecase';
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
});
registerModule(MobileServerModule);
