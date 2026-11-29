import type { HAState } from '@/features/devices/domain/ha-state.model';

/**
 * The replay mode other features read: the one switch that makes every write to Home Assistant refuse and every poll step aside while a past moment is
 * on screen. The pure functions in `replay-gate.utils.ts` are the same switch; code on a hot path (the states poll) imports them directly, anything that
 * wants a seam (a repository that guards its writes, a test) resolves this with `REPLAY_TYPES.State`.
 */
export interface IReplayState {
  /** True while a replay shows the past. */
  isReplaying(): boolean;
  /** Only the replay store turns this on and off (and the arrival preview, which freezes the states the same way). */
  setReplaying(on: boolean): void;
  /** Every call that would write to Home Assistant starts with this: it throws while a replay is showing, and always on the guest page. */
  assertLive(): void;
  /** The states poll keeps running during a replay but parks its newest list here for the moment the replay ends. */
  rememberPoll(list: readonly HAState[]): void;
  /** The newest list a poll brought while replaying (once), or null. */
  takeLatestPoll(): readonly HAState[] | null;
}
