import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { IssHttpRepository } from '@/features/sky/data/iss.http.repository';
import type { IIssClient } from './iss.http.repository.interface';
import { SKY_TYPES } from './sky.types';

export const SkyModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IIssClient>(SKY_TYPES.IssClient).to(IssHttpRepository);
});
registerModule(SkyModule);
