import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/anomaly/domain/anomaly.module';
import { AnomalyHistoryHttpRepository } from '@/features/anomaly/data/anomaly-history.http.repository';
import { AnomalyScanUseCase } from '@/features/anomaly/data/anomaly-scan.usecase';
import { ANOMALY_TYPES } from '@/features/anomaly/domain/anomaly.types';

describe('anomaly module', () => {
  it('resolves its browser symbols to their implementations, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [ANOMALY_TYPES.HistoryClient, AnomalyHistoryHttpRepository],
      [ANOMALY_TYPES.ScanUseCase, AnomalyScanUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
