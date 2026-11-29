import type { ReplayHours, Timeline } from '@/features/replay/domain/timeline.utils';

/** The browser side of GET /api/ha/history/replay: the read-only history the time bar replays. */
export interface IReplayHistoryRepository {
  /**
   * What `entities` did over the last `hours`, checked and shaped as tracks. Rejects with the server's sentence, `HTTP <status>`, a malformed answer error, or the
   * abort / timeout of `signal` (the server gives Home Assistant 30 s: its answer, or its error, arrives before the 40 s this waits).
   */
  load(entities: readonly string[], hours: ReplayHours, signal: AbortSignal): Promise<Timeline>;
}
