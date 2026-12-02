import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { within } from '@/core/utils/request-timeout.utils';
import {
  parseEventsWire,
  type EventsRequest,
  type EventsWire,
} from '@/features/time-machine/domain/events.model';
import type { IEventsRepository } from '@/features/time-machine/domain/events.repository.interface';

/** The server gives Home Assistant 15 s (src/app/api/ha/logbook/route.ts): its answer, or its error, arrives before this. */
const LOAD_TIMEOUT_MS = 25_000;

@injectable()
export class EventsHttpRepository implements IEventsRepository {
  async load(req: EventsRequest, signal?: AbortSignal): Promise<EventsWire> {
    const q = new URLSearchParams({
      entities: req.entities.join(','),
      from: String(Math.round(req.from)),
      to: String(Math.round(req.to)),
    });
    const res = await haFetch(`/api/ha/logbook?${q}`, {
      cache: 'no-store',
      signal: within(LOAD_TIMEOUT_MS, signal),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? `HTTP ${res.status}`);
    return parseEventsWire(await res.json());
  }
}
