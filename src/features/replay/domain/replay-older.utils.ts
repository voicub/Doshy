// History replay, 30 days: Home Assistant's recorder keeps about 10 days (its `purge_keep_days`), long-term statistics keep sensors with a `state_class` for years.
// For the 30 day span the numbers the recorder no longer has are filled in from those statistics (hourly averages): lights, doors and other changes older than the recorder do not exist anywhere.
// Pure: shapes the series answer of src/features/time-machine into wire events.
import { isNumeric } from '@/features/live/domain/stats.utils';
import type { EntitySeries } from '@/features/time-machine/domain/series.model';
import type { ReplayWire, WireEvent } from './timeline.utils';

/** A track that starts later than this after the window start may be missing its older part. */
export const OLDER_SLOP_MS = 2 * 3_600_000;
const SENSOR = /^sensor\./;

/** The sensors worth asking statistics for: numeric tracks that start late, and `sensor.*` entities the recorder returned nothing for. */
export function wantsOlderNumbers(wire: ReplayWire, asked: readonly string[]): string[] {
  return asked.filter((id) => {
    const events = wire.entities[id];
    if (!events) return SENSOR.test(id);
    return events.every((e) => isNumeric(e[1])) && events[0][0] > wire.from + OLDER_SLOP_MS;
  });
}

/** The statistics buckets older than a track's first change, as events in front of it. Series that are not numeric, or came from the recorder alone, add nothing. */
export function withOlderNumbers(
  wire: ReplayWire,
  series: Record<string, EntitySeries>,
): ReplayWire {
  const entities = { ...wire.entities };
  for (const [id, s] of Object.entries(series)) {
    if (s.kind !== 'numeric' || s.source === 'history') continue;
    const first = entities[id]?.[0]?.[0] ?? Infinity;
    const older: WireEvent[] = [];
    for (let i = 0; i < s.t.length; i++)
      if (s.t[i] < first && Number.isFinite(s.v[i]))
        older.push([Math.round(s.t[i]), String(Math.round(s.v[i] * 100) / 100)]);
    if (older.length) entities[id] = [...older, ...(entities[id] ?? [])];
  }
  return { ...wire, entities };
}
