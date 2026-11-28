import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { IssHttpRepository } from '@/features/sky/data/iss.http.repository';
import type { IIssClient } from '@/features/sky/domain/iss.http.repository.interface';
import { SKY_TYPES } from '@/features/sky/domain/sky.types';

export const SkyModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IIssClient>(SKY_TYPES.IssClient).to(IssHttpRepository);
});
