import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/scenes/domain/scenes.module';
import '@/features/scenes/domain/scenes.server.module';
import { getInjection as getServerInjection } from '@/core/di/container.server';
import { HaScenesGateway } from '@/features/scenes/data/ha-scenes.gateway';
import { ScenesHttpRepository } from '@/features/scenes/data/scenes.http.repository';
import { ScenesRunUseCase } from '@/features/scenes/data/scenes-run.usecase';
import { SCENES_TYPES } from '@/features/scenes/domain/scenes.types';

describe('scenes modules', () => {
  it('the browser container resolves the client, one instance', () => {
    const first = getInjection<unknown>(SCENES_TYPES.Client);
    expect(first).toBeInstanceOf(ScenesHttpRepository);
    expect(getInjection<unknown>(SCENES_TYPES.Client)).toBe(first);
  });

  it('the server container resolves the gateway and the use case, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [SCENES_TYPES.Gateway, HaScenesGateway],
      [SCENES_TYPES.RunUseCase, ScenesRunUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getServerInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getServerInjection<unknown>(symbol)).toBe(first);
    }
  });
});
