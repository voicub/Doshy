import { latestChangeWatts } from '@/features/lovelace/domain/lovelace-energy-flow-power.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';

// Power from long term statistics, for energy dashboard nodes that have no power entity: the newest 5 minute bucket of an energy statistic, as watts. A node can sum several
// statistics (two solar meters), and a grid or battery node subtracts its opposite direction. Pure.

export const STAT_BUCKET_MS = 5 * 60_000;
/** how far back to ask: enough buckets to find a recent one even when the recorder lags */ export const STAT_LOOKBACK_MS =
  45 * 60_000;

export type StatRows = Record<string, { points: readonly SeriesPoint[]; unit: string }>;

/** The watts of one statistic id from its change rows; unknown ids give null. */
export function statWattsOf(rows: StatRows, id: string, now: number): number | null {
  const r = rows[id];
  return r ? latestChangeWatts(r.points, r.unit, STAT_BUCKET_MS, now) : null;
}

/** The summed watts of several ids (null when none of them has a reading). */
export function sumStatWatts(
  known: ReadonlyMap<string, number>,
  ids: readonly string[],
): number | null {
  let total: number | null = null;
  for (const id of ids) {
    const w = known.get(id);
    if (w !== undefined) total = (total ?? 0) + w;
  }
  return total;
}
