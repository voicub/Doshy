import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { MdiCacheRepository } from '@/features/mdi-icons/data/mdi-cache.repository';
import { MdiHttpRepository } from '@/features/mdi-icons/data/mdi.http.repository';
import type { IMdiCacheRepository } from './mdi-cache.repository.interface';
import type { IMdiClient } from './mdi.http.repository.interface';
import { MDI_TYPES } from './mdi-icons.types';

export const MdiIconsModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IMdiClient>(MDI_TYPES.Client).to(MdiHttpRepository);
  options.bind<IMdiCacheRepository>(MDI_TYPES.Cache).to(MdiCacheRepository);
});
registerModule(MdiIconsModule);
