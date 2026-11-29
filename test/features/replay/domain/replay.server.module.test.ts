import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/replay/domain/replay.server.module';
import { ReplayHistoryGateway } from '@/features/replay/data/replay-history.gateway';
import { ReplayHistoryUseCase } from '@/features/replay/data/replay-history.usecase';
import { REPLAY_TYPES } from '@/features/replay/domain/replay.types';

describe('replay server module', () => {
  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [REPLAY_TYPES.HistoryGateway, ReplayHistoryGateway],
      [REPLAY_TYPES.HistoryUseCase, ReplayHistoryUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
