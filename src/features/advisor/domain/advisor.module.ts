import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AdvisorHttpRepository } from '@/features/advisor/data/advisor.http.repository';
import type { IAdvisorRepository } from './advisor.repository.interface';
import { ADVISOR_TYPES } from './advisor.types';

export const AdvisorModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IAdvisorRepository>(ADVISOR_TYPES.Repository).to(AdvisorHttpRepository);
});
registerModule(AdvisorModule);
