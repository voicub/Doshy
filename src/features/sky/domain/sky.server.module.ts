import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { IssGateway } from '@/features/sky/data/iss.gateway';
import { IssUseCase } from '@/features/sky/data/iss.usecase';
import type { IIssGateway } from './iss.gateway.interface';
import type { IIssUseCase } from './iss.usecase.interface';
import { SKY_TYPES } from './sky.types';

export const SkyServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IIssGateway>(SKY_TYPES.IssGateway).to(IssGateway);
  options.bind<IIssUseCase>(SKY_TYPES.IssUseCase).to(IssUseCase);
});
registerModule(SkyServerModule);
