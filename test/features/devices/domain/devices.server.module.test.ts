import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/devices/domain/devices.server.module';
import { CameraUseCase } from '@/features/devices/data/camera.usecase';
import { HaAreasGateway } from '@/features/devices/data/ha-areas.gateway';
import { HaAreasUseCase } from '@/features/devices/data/ha-areas.usecase';
import { HaStatesGateway } from '@/features/devices/data/ha-states.gateway';
import { HaStatesUseCase } from '@/features/devices/data/ha-states.usecase';
import { MediaArtworkUseCase } from '@/features/devices/data/media-artwork.usecase';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';

describe('devices server module', () => {
  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [DEVICES_TYPES.StatesGateway, HaStatesGateway],
      [DEVICES_TYPES.AreasGateway, HaAreasGateway],
      [DEVICES_TYPES.StatesUseCase, HaStatesUseCase],
      [DEVICES_TYPES.AreasUseCase, HaAreasUseCase],
      [DEVICES_TYPES.CameraUseCase, CameraUseCase],
      [DEVICES_TYPES.MediaArtworkUseCase, MediaArtworkUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
