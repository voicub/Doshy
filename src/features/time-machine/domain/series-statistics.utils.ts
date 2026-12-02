// The history data layer, long-term statistics: which entities need them, the websocket commands, and Home Assistant's answers as spans. Pure.
// Home Assistant keeps hourly mean, min and max (and a state) only for sensors with a state_class; every other entity has none and simply stays as the recorder shows it.
import { isRecord } from '@/core/utils/guards.utils';
import { isBad, type EntityRows, type Span } from './series-shape.utils';
import { epochMs } from './time-stamp.utils';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Windows longer than this ask daily statistics, shorter ones hourly. */
const DAILY_ABOVE_MS = 60 * DAY_MS;

export type StatsAnswer = { spans: Map<string, Span[]>; units: Map<string, string> };

/**
 * The plain numeric keys whose recorder history does not reach back to `from`: no rows at all, or the first usable row more than an hour late.
 * Only for windows that start more than a day ago (the recorder keeps recent days). A key whose rows are words is never asked.
 */
export function needsStatistics(
  keys: readonly string[],
  history: ReadonlyMap<string, EntityRows>,
  from: number,
  now: number,
): string[] {
  if (from > now - DAY_MS) return [];
  return keys.filter((key) => {
    if (key.includes('|')) return false;
    const rows = history.get(key)?.rows ?? [];
    if (!rows.every((r) => isBad(r.s) || Number.isFinite(Number(r.s)))) return false;
    const first = rows.find((r) => !isBad(r.s));
    return !first || first.t > from + HOUR_MS;
  });
}

/** `end` of the statistics window: the latest first-row time of the asked ids (the statistics are only used before it), or `to` when one has no rows. */
export function statisticsEnd(
  ids: readonly string[],
  history: ReadonlyMap<string, EntityRows>,
  to: number,
): number {
  let end = 0;
  for (const id of ids) end = Math.max(end, history.get(id)?.rows[0]?.t ?? to);
  return Math.min(to, end);
}

/** The two websocket commands: the statistics themselves and the units they are in. */
export function statisticsCommands(ids: readonly string[], from: number, end: number) {
  return {
    during: {
      type: 'recorder/statistics_during_period',
      start_time: new Date(from).toISOString(),
      end_time: new Date(end).toISOString(),
      statistic_ids: ids,
      period: end - from > DAILY_ABOVE_MS ? 'day' : 'hour',
      types: ['mean', 'min', 'max', 'state'],
    },
    metadata: { type: 'recorder/get_statistics_metadata', statistic_ids: ids },
  };
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** `statistics_during_period`'s answer (`{ id: [{ start, end, mean, min, max, state }] }`, times as ms or ISO text) as ascending spans per id; a row without a usable value is skipped. */
export function parseStatistics(raw: unknown, from: number): Map<string, Span[]> {
  const out = new Map<string, Span[]>();
  if (!isRecord(raw)) return out;
  for (const [id, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const spans: Span[] = [];
    for (const row of list as unknown[]) {
      if (!isRecord(row)) continue;
      const start = epochMs(row.start);
      const end = epochMs(row.end);
      const mean = finite(row.mean) ? row.mean : row.state;
      if (start === null || end === null || !finite(mean) || end <= start) continue;
      const lo = finite(row.min) ? row.min : mean;
      const hi = finite(row.max) ? row.max : mean;
      spans.push({
        a: Math.max(from, start),
        b: end,
        mean,
        lo: Math.min(lo, mean),
        hi: Math.max(hi, mean),
      });
    }
    spans.sort((x, y) => x.a - y.a);
    if (spans.length) out.set(id, spans);
  }
  return out;
}

/** `get_statistics_metadata`'s answer (a list with `statistic_id` and `statistics_unit_of_measurement`) as units per id. */
export function parseStatisticUnits(raw: unknown): Map<string, string> {
  const out = new Map<string, string>();
  if (!Array.isArray(raw)) return out;
  for (const m of raw as unknown[])
    if (
      isRecord(m) &&
      typeof m.statistic_id === 'string' &&
      typeof m.statistics_unit_of_measurement === 'string'
    )
      out.set(m.statistic_id, m.statistics_unit_of_measurement);
  return out;
}
