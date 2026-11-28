import { createHash } from 'node:crypto';
import { inject, injectable } from 'inversify';
import { MAIN_HOME, MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache, type TtlCache } from '@/core/utils/ttl-cache.utils';
import type {
  IHaStatesGateway,
  StatesSnapshot,
} from '@/features/devices/domain/ha-states.gateway.interface';
import { shapeStates } from '@/features/devices/domain/ha-states.utils';

const STATES_TTL_MS = 1000;

/** The ETag also covers the home's id: two homes that happen to report the same list still never validate each other's copy. */
export function snapshotOf(all: unknown, homeId: string = MAIN_HOME): StatesSnapshot {
  const body = JSON.stringify(shapeStates(all));
  return {
    body,
    etag: `"${createHash('sha1').update(homeId).update('\0').update(body).digest('base64url')}"`,
  };
}

const g = globalThis as typeof globalThis & { __doshyStates?: TtlCache<StatesSnapshot> };

@injectable()
export class HaStatesGateway implements IHaStatesGateway {
  // On globalThis so the routes that change things (service, toggle) and the one that reads share it, also across Next dev's hot reloads. One entry per home.
  private readonly cache = (g.__doshyStates ??= ttlCache<StatesSnapshot>(
    STATES_TTL_MS,
    MAX_HOMES + 1,
  ));

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  snapshot(home: HaHome, req: Request): Promise<StatesSnapshot> {
    const fetchHa = this.ha.fetchOf(home);
    const load = async (): Promise<unknown> => {
      try {
        const res = await fetchHa('states');
        if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
        const list: unknown = await res.json();
        this.ha.note(req, home, null);
        return list;
      } catch (e) {
        this.ha.note(req, home, e);
        throw e;
      }
    };
    return this.shared(home.id, load);
  }

  shared(homeId: string, load: () => Promise<unknown>): Promise<StatesSnapshot> {
    return this.cache.get(homeId, async () => snapshotOf(await load(), homeId));
  }

  forget(): void {
    this.cache.clear();
  }
}
