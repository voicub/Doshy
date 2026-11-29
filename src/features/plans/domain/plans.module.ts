import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/models/domain/models.module';
import { documentSync } from '@/core/di/document-sync.runtime';
import { PlansHttpRepository } from '@/features/plans/data/plans.http.repository';
import type { IPlanSync } from './plan-sync.service.interface';
import type { IPlansClient } from './plans.http.repository.interface';
import { PLANS_TYPES } from './plans.types';

export const PlansModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IPlansClient>(PLANS_TYPES.PlansClient).to(PlansHttpRepository);
  options.bind<IPlanSync>(PLANS_TYPES.PlanSync).toDynamicValue(() => documentSync);
});
registerModule(PlansModule);
