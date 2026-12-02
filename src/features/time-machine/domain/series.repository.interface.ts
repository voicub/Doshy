import type { SeriesBundle, SeriesRequest } from './series.model';

/** The browser side of GET /api/ha/series: numeric entities as uniform buckets (recorder history, long-term statistics for what the recorder no longer keeps), the rest as state changes. */
export interface ISeriesRepository {
  /** Rejects with the server's plain message. One request for all the entities. */
  load(req: SeriesRequest, signal?: AbortSignal): Promise<SeriesBundle>;
}
