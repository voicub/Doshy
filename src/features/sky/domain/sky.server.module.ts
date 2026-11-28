import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { IssGateway } from '@/features/sky/data/iss.gateway';
import { IssUseCase } from '@/features/sky/data/iss.usecase';
import type { IIssGateway } from '@/features/sky/domain/iss.gateway.interface';
import type { IIssUseCase } from '@/features/sky/domain/iss.usecase.interface';
import { SKY_TYPES } from '@/features/sky/domain/sky.types';

export const SkyServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IIssGateway>(SKY_TYPES.IssGateway).to(IssGateway);
  options.bind<IIssUseCase>(SKY_TYPES.IssUseCase).to(IssUseCase);
});
