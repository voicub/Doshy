// The event feed, the wire model: what GET /api/ha/logbook answers (Home Assistant's logbook, read only, nothing duplicated in Doshy).
import { isRecord } from '@/core/utils/guards.utils';
import { SERIES_ENTITY } from './series.model';

export const MAX_EVENT_ENTITIES = 40;
export const MAX_EVENT_ENTRIES = 3000;
export const MAX_EVENT_SPAN_MS = 31 * 24 * 3_600_000;

/** One logbook line: when, which entity, the state it went to, and (when Home Assistant knows) what caused it ("Night heating schedule"). */
export type LogEntry = { t: number; entity: string; state: string; by?: string };

export type EventsWire = {
  from: number;
  to: number;
  entries: LogEntry[];
  /** More lines existed than `MAX_EVENT_ENTRIES`: the newest are kept. */
  truncated: boolean;
};

export type EventsRequest = { entities: readonly string[]; from: number; to: number };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function parseEventsWire(raw: unknown): EventsWire {
  if (!isRecord(raw) || !Array.isArray(raw.entries) || !finite(raw.from) || !finite(raw.to))
    throw new Error('The logbook answer was not in the expected shape');
  const entries: LogEntry[] = [];
  for (const e of raw.entries.slice(0, MAX_EVENT_ENTRIES) as unknown[]) {
    if (!isRecord(e) || !finite(e.t) || typeof e.state !== 'string' || typeof e.entity !== 'string')
      continue;
    if (!SERIES_ENTITY.test(e.entity) || e.state.length > 80) continue;
    const by = typeof e.by === 'string' && e.by ? e.by.slice(0, 60) : undefined;
    entries.push(
      by
        ? { t: e.t, entity: e.entity, state: e.state, by }
        : { t: e.t, entity: e.entity, state: e.state },
    );
  }
  entries.sort((a, b) => a.t - b.t);
  return { from: raw.from, to: raw.to, entries, truncated: raw.truncated === true };
}
