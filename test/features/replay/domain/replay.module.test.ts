import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/replay/domain/replay.module';
import { replayStateService } from '@/features/replay/application/replay-state.service';
import { ReplayHistoryHttpRepository } from '@/features/replay/data/replay-history.http.repository';
import { REPLAY_TYPES } from '@/features/replay/domain/replay.types';

describe('browser container, replay', () => {
  it('resolves State to the replay state service', () => {
    expect(getInjection(REPLAY_TYPES.State)).toBe(replayStateService);
  });

  it('resolves HistoryRepository to the http repository, always the same instance', () => {
    const first = getInjection(REPLAY_TYPES.HistoryRepository);
    expect(first).toBeInstanceOf(ReplayHistoryHttpRepository);
    expect(getInjection(REPLAY_TYPES.HistoryRepository)).toBe(first);
  });
});
