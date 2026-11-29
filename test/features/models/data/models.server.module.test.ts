import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import { ModelLibraryUseCase } from '@/features/models/data/model-library.usecase';
import { ResourcesSqliteRepository } from '@/features/models/data/resources.sqlite.repository';
import { ResourcesUseCase } from '@/features/models/data/resources.usecase';
import { SketchfabEnv } from '@/features/models/data/sketchfab-env.service';
import { SketchfabGateway } from '@/features/models/data/sketchfab.gateway';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

describe('models server module', () => {
  it('resolves every server binding to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [MODELS_TYPES.SketchfabEnv, SketchfabEnv],
      [MODELS_TYPES.SketchfabGateway, SketchfabGateway],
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
});
