import { ApplicationContainer } from '@/core/di/container';
import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { FakeModelSource } from '@test/features/models/data/model-source.fake';
import { FakeSketchfabGateway } from '@test/features/models/domain/sketchfab.gateway.fake';

/** Puts a use case on scripted libraries in the real container, so a route test runs the real route and use case without a network. Fresh rate limits every call. */
export function bindLibrary(sources: FakeModelSource[]): ModelLibraryUseCase {
  getInjection<unknown>(MODELS_TYPES.SketchfabEnv); // loads the module
  const library = new ModelLibraryUseCase(
    new FakeSketchfabGateway(),
    new ModelSourceRegistry(sources),
  );
  ApplicationContainer.rebindSync<IModelLibraryUseCase>(
    MODELS_TYPES.LibraryUseCase,
  ).toConstantValue(library);
  return library;
}
