import { randomBytes } from 'node:crypto';
import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AutomationsGateway } from '@/features/automations/data/automations.gateway';
import { AutomationsUseCase } from '@/features/automations/data/automations.usecase';
import type { IAutomationsGateway } from './automations.gateway.interface';
import { AUTOMATIONS_TYPES } from './automations.types';
import type { IAutomationsUseCase } from './automations.usecase.interface';

export const AutomationsServerModule = new ContainerModule(
  (options: ContainerModuleLoadOptions) => {
    options.bind<IAutomationsGateway>(AUTOMATIONS_TYPES.Gateway).to(AutomationsGateway);
    options
      .bind<() => string>(AUTOMATIONS_TYPES.RandomId)
      .toConstantValue(() => randomBytes(6).toString('hex'));
    options.bind<IAutomationsUseCase>(AUTOMATIONS_TYPES.UseCase).to(AutomationsUseCase);
  },
);
registerModule(AutomationsServerModule);
