import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { DB_TYPES } from '@/core/services/db/db.types';
import type { IDbInfoContributor } from '@/core/services/db/info.service.interface';
import { ResourcesDbInfoAdapter } from '@/features/models/data/resources-db-info.adapter';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ResourcesSqliteRepository } from '@/features/models/data/resources.sqlite.repository';
import { ResourcesUseCase } from '@/features/models/data/resources.usecase';
import { SketchfabEnv } from '@/features/models/data/sketchfab-env.service';
import { SketchfabGateway } from '@/features/models/data/sketchfab.gateway';
import type { IModelLibraryUseCase } from './model-library.usecase.interface';
import { MODELS_TYPES } from './models.types';
import type { IResourcesRepository } from './resources.repository.interface';
import type { IResourcesUseCase } from './resources.usecase.interface';
import type { ISketchfabEnv } from './sketchfab-env.service.interface';
import type { ISketchfabGateway } from './sketchfab.gateway.interface';

export const ModelsServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ISketchfabEnv>(MODELS_TYPES.SketchfabEnv).to(SketchfabEnv);
  options.bind<ISketchfabGateway>(MODELS_TYPES.SketchfabGateway).to(SketchfabGateway);
  options.bind<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase).to(ModelLibraryUseCase);
  options
    .bind<IResourcesRepository>(MODELS_TYPES.ResourcesRepository)
    .to(ResourcesSqliteRepository);
  options.bind<IResourcesUseCase>(MODELS_TYPES.ResourcesUseCase).to(ResourcesUseCase);
  options.bind<IDbInfoContributor>(DB_TYPES.InfoContributor).to(ResourcesDbInfoAdapter);
});
