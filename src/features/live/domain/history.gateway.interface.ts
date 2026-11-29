import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { HistoryResult } from '@/features/live/domain/history.repository.interface';

/** Home Assistant's history of some entities, shaped into series for the statistics, the sparklines and the mobile graph. Server only. */
export interface IHistoryGateway {
  /**
   * `entities` over the last `hours`: numeric ones bucket-averaged to at most `points`, the rest as state changes, each of `attrs` as an `entity|attr` change
   * series. Cached about 30 s per home and query; concurrent callers share one fetch. Throws when Home Assistant cannot be asked.
   */
  load(
    home: HaHome,
    entities: string[],
    attrs: string[],
    hours: number,
    points: number,
  ): Promise<HistoryResult>;
}
