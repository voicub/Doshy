import { injectable } from 'inversify';
import { HaWebSocket, allowHome } from '@/core/services/home-assistant/ha-server.utils';
import { wsCommand } from '@/core/services/home-assistant/ha-ws-command.utils';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import type { IEventsGateway } from '@/features/time-machine/domain/events.gateway.interface';
import type { EventsWire } from '@/features/time-machine/domain/events.model';
import { shapeLogbook } from '@/features/time-machine/domain/events-shape.utils';

const FAILURE = 'Home Assistant could not read its logbook';
const TIMEOUT_MS = 15_000;
const CACHE_MS = 30_000;
const CACHE_MAX = 40;
const MINUTE_MS = 60_000;

/** Home Assistant's logbook over its websocket API (`logbook/get_events`). Read only. */
@injectable()
export class EventsGateway implements IEventsGateway {
  private readonly cache = ttlCache<EventsWire>(CACHE_MS, CACHE_MAX);

  load(home: HaHome, entities: string[], from: number, to: number): Promise<EventsWire> {
    const key = `${home.id}|${[...entities].sort().join(',')}|${Math.floor(from / MINUTE_MS)}|${Math.floor(to / MINUTE_MS)}`;
    return this.cache.get(key, () => this.fetch(home, entities, from, to));
  }

  private async fetch(home: HaHome, entities: string[], from: number, to: number): Promise<EventsWire> {
    await allowHome(home);
    const raw = await wsCommand(
      home.baseUrl,
      home.token,
      HaWebSocket,
      {
        type: 'logbook/get_events',
        start_time: new Date(from).toISOString(),
        end_time: new Date(to).toISOString(),
        entity_ids: entities,
      },
      FAILURE,
      TIMEOUT_MS,
    );
    return shapeLogbook(raw, from, to);
  }
}
