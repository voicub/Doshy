import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/live/domain/live.server.module';
import { HistoryGateway } from '@/features/live/data/history.gateway';
import { HistoryUseCase } from '@/features/live/data/history.usecase';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

describe('live server module', () => {
  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [LIVE_TYPES.HistoryGateway, HistoryGateway],
      [LIVE_TYPES.HistoryUseCase, HistoryUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
