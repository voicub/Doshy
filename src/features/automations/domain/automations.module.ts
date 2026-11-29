import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AutomationsHttpRepository } from '@/features/automations/data/automations.http.repository';
import type { IAutomationsClient } from './automations.http.repository.interface';
import { AUTOMATIONS_TYPES } from './automations.types';

export const AutomationsModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IAutomationsClient>(AUTOMATIONS_TYPES.Client).to(AutomationsHttpRepository);
});
registerModule(AutomationsModule);
