import { afterEach, describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { replayStateService } from '@/features/replay/application/replay-state.service';
import { isReplaying, REPLAY_OFF } from '@/features/replay/domain/replay-gate.utils';

const list: HAState[] = [{ entity_id: 'light.a', state: 'on', attributes: {} }];

afterEach(() => {
  replayStateService.setReplaying(false);
  replayStateService.takeLatestPoll();
});

describe('replayStateService', () => {
  it('lets writes through while live and refuses them while replaying', () => {
    expect(() => replayStateService.assertLive()).not.toThrow();
    replayStateService.setReplaying(true);
    expect(() => replayStateService.assertLive()).toThrow(REPLAY_OFF);
    replayStateService.setReplaying(false);
    expect(() => replayStateService.assertLive()).not.toThrow();
  });

  it('is the same switch as the pure gate', () => {
    replayStateService.setReplaying(true);
    expect(isReplaying()).toBe(true);
    expect(replayStateService.isReplaying()).toBe(true);
    replayStateService.setReplaying(false);
    expect(isReplaying()).toBe(false);
  });

  it('keeps the newest parked poll and hands it out once', () => {
    const newer: HAState[] = [{ entity_id: 'light.a', state: 'off', attributes: {} }];
    replayStateService.rememberPoll(list);
    replayStateService.rememberPoll(newer);
    expect(replayStateService.takeLatestPoll()).toBe(newer);
    expect(replayStateService.takeLatestPoll()).toBeNull();
  });
});
