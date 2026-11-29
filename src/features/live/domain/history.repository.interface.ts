import type { Series } from './stats.utils';

export type HistoryResult = { from: number; to: number; series: Record<string, Series> };
export type HistoryOptions = { points?: number; attrs?: string[]; signal?: AbortSignal };

/** The browser side of GET /api/ha/history: numeric entities bucket-averaged, the rest as state changes. */
export interface IHistoryRepository {
  /** Series keys are entity ids, or `entity|attr` for each requested attribute. Rejects with the server's message. */
  fetchHistory(entities: string[], hours: number, opts?: HistoryOptions): Promise<HistoryResult>;
}
