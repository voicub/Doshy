import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { CustomCatalogRepository } from '@/features/catalog/data/custom-catalog.repository';
import { CATALOG_TYPES } from './catalog.types';
import type { ICustomCatalogRepository } from './custom-catalog.repository.interface';

export const CatalogModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<ICustomCatalogRepository>(CATALOG_TYPES.CustomCatalogRepository)
    .to(CustomCatalogRepository);
});
registerModule(CatalogModule);
