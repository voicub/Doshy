import {
  assertLive,
  isReplaying,
  rememberPoll,
  setReplaying,
  takeLatestPoll,
} from '@/features/replay/domain/replay-gate.utils';
import type { IReplayState } from '@/features/replay/domain/replay-state.service.interface';

/** The gate of replay-gate.utils.ts as an `IReplayState`: it holds no state of its own, so the poll and every guard see the same switch. */
export const replayStateService: IReplayState = {
  isReplaying,
  setReplaying,
  assertLive,
  rememberPoll,
  takeLatestPoll,
};
