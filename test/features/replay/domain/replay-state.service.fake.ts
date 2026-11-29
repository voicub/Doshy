import { FakeBase } from '@test/support/fake-base';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { REPLAY_OFF } from '@/features/replay/domain/replay-gate.utils';
import type { IReplayState } from '@/features/replay/domain/replay-state.service.interface';

/** An in-memory replay switch (its own, not the module-level one of replay-gate.utils.ts): live until `setReplaying(true)`, then every write refuses. */
export class FakeReplayState extends FakeBase<keyof IReplayState> implements IReplayState {
  private replaying = false;
  private freshest: readonly HAState[] | null = null;

  isReplaying(): boolean {
    this.record('isReplaying', []);
    return this.replaying;
  }

  setReplaying(on: boolean): void {
    this.record('setReplaying', [on]);
    this.replaying = on;
  }

  assertLive(): void {
    this.record('assertLive', []);
    if (this.replaying) throw new Error(REPLAY_OFF);
  }

  rememberPoll(list: readonly HAState[]): void {
    this.record('rememberPoll', [list]);
    this.freshest = list;
  }

  takeLatestPoll(): readonly HAState[] | null {
    this.record('takeLatestPoll', []);
    const list = this.freshest;
    this.freshest = null;
    return list;
  }
}
