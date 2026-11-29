import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { DashboardsSqliteRepository } from '@/features/plans/data/dashboards.sqlite.repository';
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
});
registerModule(PlansServerModule);
