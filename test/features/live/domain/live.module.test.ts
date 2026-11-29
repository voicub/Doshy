import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/live/domain/live.module';
import { HistoryHttpRepository } from '@/features/live/data/history.http.repository';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

describe('browser container, live', () => {
  it('resolves HistoryRepository to its class, always the same instance', () => {
    const first = getInjection(LIVE_TYPES.HistoryRepository);
    expect(first).toBeInstanceOf(HistoryHttpRepository);
    expect(getInjection(LIVE_TYPES.HistoryRepository)).toBe(first);
  });
});
