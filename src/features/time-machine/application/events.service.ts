// The event feed, the browser client: logbook lines (Home Assistant's own record, read only) as events, cached 60 s per entity list and window.
// Used by the event timeline panel, and by any layer that wants "what happened" (the cold-room explanation reads door, window and heating events here).
import { getInjection } from '@/core/di/container';
import { createRetainer } from '@/core/utils/retainer.utils';
import { abortable } from '@/features/time-machine/application/abortable.utils';
import '@/features/time-machine/domain/time-machine.module';
import {
  MAX_EVENT_ENTITIES,
  type EventsRequest,
  type EventsWire,
} from '@/features/time-machine/domain/events.model';
import type { IEventsRepository } from '@/features/time-machine/domain/events.repository.interface';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

const TTL_MS = 60_000;
const MAX_ENTRIES = 16;
const MINUTE = 60_000;

const cache = new Map<string, { at: number; value: Promise<EventsWire> }>();
const repo = () => getInjection<IEventsRepository>(TIME_MACHINE_TYPES.EventsRepository);

/** Logbook lines for `entities` in [from, to], oldest first. More than `MAX_EVENT_ENTITIES` ids are split into several requests. Cached 60 s; a failure is never kept. */
export async function loadEvents(req: EventsRequest, signal?: AbortSignal): Promise<EventsWire> {
  const ids = [...new Set(req.entities)].sort();
  if (ids.length > MAX_EVENT_ENTITIES) {
    const parts: Promise<EventsWire>[] = [];
    for (let i = 0; i < ids.length; i += MAX_EVENT_ENTITIES)
      parts.push(loadEvents({ ...req, entities: ids.slice(i, i + MAX_EVENT_ENTITIES) }, signal));
    const all = await Promise.all(parts);
    return {
      from: req.from,
      to: req.to,
      entries: all.flatMap((w) => w.entries).sort((a, b) => a.t - b.t),
      truncated: all.some((w) => w.truncated),
    };
  }
  const from = Math.floor(req.from / MINUTE) * MINUTE;
  const to = Math.ceil(req.to / MINUTE) * MINUTE;
  const key = `${ids.join(',')}|${from / MINUTE}|${to / MINUTE}`;
  const now = Date.now();
  let hit = cache.get(key);
  if (!hit || now - hit.at > TTL_MS) {
    const value = repo().load({ entities: ids, from, to }); // shared: one caller's abort must not cancel it
    const mine = { at: now, value };
    hit = mine;
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
    cache.set(key, mine);
    value.catch(() => {
      if (cache.get(key) === mine) cache.delete(key);
    });
  }
  return abortable(hit.value, signal);
}

export const clearEventsCache = (): void => cache.clear();

/** The cache lives while the feed of a panel is mounted: the last one to unmount forgets every answer. */
export const retainEventsCache = createRetainer(() => undefined, clearEventsCache);
