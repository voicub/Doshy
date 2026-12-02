// The event feed, the server side shaping: Home Assistant's logbook items into `LogEntry` lines. Pure.
import { isRecord } from '@/core/utils/guards.utils';
import { MAX_EVENT_ENTRIES, type EventsWire, type LogEntry } from './events.model';
import { SERIES_ENTITY } from './series.model';
import { epochMs } from './time-stamp.utils';

const MAX_STATE = 80;
const MAX_BY = 60;
/** What caused a line, best name first: the entity that did it ("Night schedule"), the user or automation, the service that was called. */
const CAUSES = ['context_entity_id_name', 'context_name', 'context_service'] as const;

function causeOf(item: Record<string, unknown>): string | undefined {
  for (const k of CAUSES) {
    const v = item[k];
    if (typeof v === 'string' && v.trim()) return v.trim().slice(0, MAX_BY);
  }
  return undefined;
}

/**
 * `logbook/get_events`' answer as lines, oldest first. Items without an entity or a state (automation and script runs, messages) are skipped.
 * More than `MAX_EVENT_ENTRIES` keeps the newest and sets `truncated`.
 */
export function shapeLogbook(raw: unknown, from: number, to: number): EventsWire {
  const entries: LogEntry[] = [];
  for (const item of Array.isArray(raw) ? (raw as unknown[]) : []) {
    if (!isRecord(item) || typeof item.entity_id !== 'string' || typeof item.state !== 'string')
      continue;
    const t = epochMs(item.when);
    if (t === null || !SERIES_ENTITY.test(item.entity_id) || !item.state) continue;
    const by = causeOf(item);
    entries.push({
      t,
      entity: item.entity_id,
      state: item.state.slice(0, MAX_STATE),
      ...(by && { by }),
    });
  }
  entries.sort((a, b) => a.t - b.t);
  const truncated = entries.length > MAX_EVENT_ENTRIES;
  return { from, to, entries: truncated ? entries.slice(-MAX_EVENT_ENTRIES) : entries, truncated };
}
