import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/time-machine/domain/time-machine.server.module';
import { EventsGateway } from '@/features/time-machine/data/events.gateway';
import { EventsUseCase } from '@/features/time-machine/data/events.usecase';
import { SeriesGateway } from '@/features/time-machine/data/series.gateway';
import { SeriesUseCase } from '@/features/time-machine/data/series.usecase';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

describe('time machine server module', () => {
  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [TIME_MACHINE_TYPES.SeriesGateway, SeriesGateway],
      [TIME_MACHINE_TYPES.SeriesUseCase, SeriesUseCase],
      [TIME_MACHINE_TYPES.EventsGateway, EventsGateway],
      [TIME_MACHINE_TYPES.EventsUseCase, EventsUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
