import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/anomaly/domain/anomaly.server.module';
import { AnomalyHistoryGateway } from '@/features/anomaly/data/anomaly-history.gateway';
import { AnomalyUseCase } from '@/features/anomaly/data/anomaly.usecase';
import { ANOMALY_TYPES } from '@/features/anomaly/domain/anomaly.types';

describe('anomaly server module', () => {
  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [ANOMALY_TYPES.HistoryGateway, AnomalyHistoryGateway],
      [ANOMALY_TYPES.UseCase, AnomalyUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
