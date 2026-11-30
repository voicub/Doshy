import { createAsyncCache, createThrottle } from '@/features/lovelace/domain/lovelace-cache.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { requestKey, type StatField } from '@/features/lovelace/domain/lovelace-series.utils';

// Home Assistant history and long-term statistics for the cards: cached (a minute for history, five for statistics), asked at most every 150 ms across all cards, and bounded.
// What comes back is the raw answer; domain/lovelace-series.utils.ts reads it.

const history = createAsyncCache<unknown>(60_000);
const stats = createAsyncCache<unknown>(5 * 60_000);
const space = createThrottle(150);
const later = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type HistoryOptions = {
  /** states only (no attributes): much smaller; set false to read an attribute */ noAttributes?: boolean;
  /** the first row is the state at `from` */ includeStart?: boolean;
};

export async function fetchHistory(hass: Hass, ids: readonly string[], from: number, to: number, o: HistoryOptions = {}): Promise<unknown> {
  const key = `${requestKey('h', ids, from, to)}|${o.noAttributes === false ? 'a' : 'n'}`;
  return history.get(key, async () => {
    await later(space());
    return hass.callWS<unknown>({
      type: 'history/history_during_period',
      start_time: new Date(from).toISOString(),
      end_time: new Date(to).toISOString(),
      entity_ids: [...ids],
      include_start_time_state: o.includeStart !== false,
      significant_changes_only: false,
      minimal_response: true,
      no_attributes: o.noAttributes !== false,
    });
  });
}

export type StatPeriod = '5minute' | 'hour' | 'day' | 'week' | 'month';

export async function fetchStatistics(hass: Hass, ids: readonly string[], from: number, to: number, period: StatPeriod, types: readonly StatField[] = ['mean', 'min', 'max', 'sum', 'state', 'change']): Promise<unknown> {
  const key = `${requestKey('s', ids, from, to, 300_000)}|${period}|${types.join('')}`;
  return stats.get(key, async () => {
    await later(space());
    return hass.callWS<unknown>({
      type: 'recorder/statistics_during_period',
      start_time: new Date(from).toISOString(),
      end_time: new Date(to).toISOString(),
      statistic_ids: [...ids],
      period,
      types: [...types],
    });
  });
}

/** What the statistics recorder has for these ids (units, whether it is a sum), for choosing the right field. */
export async function fetchStatisticMetadata(hass: Hass, ids: readonly string[]): Promise<Record<string, { unit?: string; hasSum: boolean }>> {
  const rows = await hass.callWS<{ statistic_id: string; display_unit_of_measurement?: string; statistics_unit_of_measurement?: string; has_sum?: boolean }[]>({
    type: 'recorder/get_statistics_metadata',
    statistic_ids: [...ids],
  });
  return Object.fromEntries(rows.map((r) => [r.statistic_id, { unit: r.display_unit_of_measurement ?? r.statistics_unit_of_measurement, hasSum: !!r.has_sum }]));
}

export const clearHistoryCache = (): void => {
  history.clear();
  stats.clear();
};
