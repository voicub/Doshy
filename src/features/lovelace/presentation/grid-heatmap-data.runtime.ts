import type { Hass, SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { entriesInto } from '@/features/lovelace/domain/lovelace-grid-calendar.utils';
import type { HeatSettings } from '@/features/lovelace/domain/lovelace-grid-heatmap-config.utils';
import {
  historyRows,
  numericPoints,
  stateSegments,
  statPoints,
} from '@/features/lovelace/domain/lovelace-series.utils';
import { fetchHistory, fetchStatistics } from '@/features/lovelace/presentation/history.runtime';

/** The points the heatmap colours, from Home Assistant: long term statistics (daily rows, hourly for the hour by weekday layout) or the recorder history (the readings, or one point per entry into the counted state). */
export async function readHeatPoints(
  hass: Hass,
  id: string,
  s: HeatSettings,
  from: number,
  to: number,
): Promise<SeriesPoint[]> {
  if (s.source === 'statistics') {
    const answer = await fetchStatistics(
      hass,
      [id],
      from,
      to,
      s.mode === 'hours' ? 'hour' : 'day',
      [s.statistic],
    );
    return statPoints(answer, id, s.statistic);
  }
  const rows = historyRows(
    await fetchHistory(hass, [id], from, to, { includeStart: !!s.countState }),
    id,
  );
  return s.countState
    ? entriesInto(stateSegments(rows, from, to), s.countState, from)
    : numericPoints(rows);
}
