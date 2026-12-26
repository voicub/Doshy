import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import '@/features/polyhaven/domain/polyhaven.server.module';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ModelSourceEnv } from '@/features/models/data/model-source-env.service';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import { ResourcesSqliteRepository } from '@/features/models/data/resources.sqlite.repository';
import { ResourcesUseCase } from '@/features/models/data/resources.usecase';
import { SafeFetchService } from '@/features/models/data/safe-fetch.service';
import { SketchfabEnv } from '@/features/models/data/sketchfab-env.service';
import { SketchfabGateway } from '@/features/models/data/sketchfab.gateway';
import { KhronosSource } from '@/features/models/data/sources/khronos.source';
import { LinkSource } from '@/features/models/data/sources/link.source';
import { NasaSource } from '@/features/models/data/sources/nasa.source';
import { PolyHavenSource } from '@/features/models/data/sources/polyhaven.source';
import { PolyPizzaSource } from '@/features/models/data/sources/polypizza.source';
import { SketchfabSource } from '@/features/models/data/sources/sketchfab.source';
import { SmithsonianSource } from '@/features/models/data/sources/smithsonian.source';
import type { IModelLibraryUseCase } from './model-library.usecase.interface';
import type { IModelSource } from './model.source.interface';
import type { IModelSourceEnv } from './model-source-env.service.interface';
import type { IModelSourceRegistry } from './model-source.registry.interface';
import { MODELS_TYPES } from './models.types';
import type { IResourcesRepository } from './resources.repository.interface';
import type { IResourcesUseCase } from './resources.usecase.interface';
import type { ISafeFetch } from './safe-fetch.service.interface';
import type { ISketchfabEnv } from './sketchfab-env.service.interface';
import type { ISketchfabGateway } from './sketchfab.gateway.interface';

/** One class per library; the registry sorts them into chip order. */
const SOURCES = [
  SketchfabSource,
  PolyHavenSource,
  PolyPizzaSource,
  SmithsonianSource,
  KhronosSource,
  NasaSource,
  LinkSource,
];

export const ModelsServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ISketchfabEnv>(MODELS_TYPES.SketchfabEnv).to(SketchfabEnv);
  options.bind<ISketchfabGateway>(MODELS_TYPES.SketchfabGateway).to(SketchfabGateway);
  options.bind<IModelSourceEnv>(MODELS_TYPES.SourceEnv).to(ModelSourceEnv);
  options.bind<ISafeFetch>(MODELS_TYPES.SafeFetch).to(SafeFetchService);
  for (const source of SOURCES) options.bind<IModelSource>(MODELS_TYPES.Source).to(source);
  options.bind<IModelSourceRegistry>(MODELS_TYPES.SourceRegistry).to(ModelSourceRegistry);
  options.bind<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase).to(ModelLibraryUseCase);
  options
    .bind<IResourcesRepository>(MODELS_TYPES.ResourcesRepository)
    .to(ResourcesSqliteRepository);
  options.bind<IResourcesUseCase>(MODELS_TYPES.ResourcesUseCase).to(ResourcesUseCase);
});
registerModule(ModelsServerModule);
