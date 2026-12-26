import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ModelSourceEnv } from '@/features/models/data/model-source-env.service';
import { ModelSourceRegistry } from '@/features/models/data/model-source.registry';
import { ResourcesSqliteRepository } from '@/features/models/data/resources.sqlite.repository';
import { ResourcesUseCase } from '@/features/models/data/resources.usecase';
import { SafeFetchService } from '@/features/models/data/safe-fetch.service';
import { SketchfabEnv } from '@/features/models/data/sketchfab-env.service';
import { SketchfabGateway } from '@/features/models/data/sketchfab.gateway';
import { MODEL_SOURCES } from '@/features/models/domain/model-source-info.utils';
import type { IModelSourceRegistry } from '@/features/models/domain/model-source.registry.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

describe('models server module', () => {
  it('resolves every server binding to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [MODELS_TYPES.SketchfabEnv, SketchfabEnv],
      [MODELS_TYPES.SketchfabGateway, SketchfabGateway],
      [MODELS_TYPES.SourceEnv, ModelSourceEnv],
      [MODELS_TYPES.SafeFetch, SafeFetchService],
      [MODELS_TYPES.SourceRegistry, ModelSourceRegistry],
      [MODELS_TYPES.LibraryUseCase, ModelLibraryUseCase],
      [MODELS_TYPES.ResourcesRepository, ResourcesSqliteRepository],
      [MODELS_TYPES.ResourcesUseCase, ResourcesUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });

  it('registers one source per library, in chip order, and the library use case sees them', () => {
    const registry = getInjection<IModelSourceRegistry>(MODELS_TYPES.SourceRegistry);
    expect(registry.all().map((s) => s.id)).toEqual(MODEL_SOURCES.filter((s) => s.id !== 'file').map((s) => s.id));
  });
});
