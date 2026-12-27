import { inject, injectable } from 'inversify';
import type { IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { homeOfPlan, homesExist } from '@/core/services/home-assistant/ha-connections.utils';
import { mainConfigured, resolveHaIn, type HaHome } from '@/core/services/home-assistant/ha-server.utils';
import { peekLiveStates } from '@/core/services/home-assistant/ha-state-mirror.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaFetch,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { MAX_SINGLE_READS } from '@/features/appliances/domain/curtain-automation.constants';
import type {
  EntityReading,
  ICurtainHomeGateway,
  ICurtainHomeLink,
} from '@/features/appliances/domain/curtain-automation.gateway.interface';

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? { ...v } : {});

const reading = (s: unknown): [string, EntityReading] | null =>
  s &&
  typeof s === 'object' &&
  'entity_id' in s &&
  typeof s.entity_id === 'string' &&
  'state' in s &&
  typeof s.state === 'string'
    ? [s.entity_id, { state: s.state, attributes: asRecord('attributes' in s ? s.attributes : undefined) }]
    : null;

/** The current state of each entity (a missing one is just absent from the result). */
async function readEntities(
  fetchHa: HaFetch,
  ids: string[],
  home: HaHome,
): Promise<Map<string, EntityReading>> {
  const want = new Set(ids);
  const seen = new Map<string, EntityReading>();
  const live = peekLiveStates(home); // a page keeps a live copy of the states while it is open: then the rule asks Home Assistant nothing
  if (live) {
    for (const s of live.list) {
      const r = reading(s);
      if (r && want.has(r[0])) seen.set(...r);
    }
    return seen;
  }
  if (want.size <= MAX_SINGLE_READS) {
    await Promise.all(
      [...want].map(async (id) => {
        const res = await fetchHa(`states/${id}`);
        if (res.status === 404) return;
        if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
        const r = reading(await res.json());
        if (!r || r[0] !== id) throw new Error('Home Assistant sent something unexpected');
        seen.set(...r);
      }),
    );
    return seen;
  }
  const res = await fetchHa('states');
  if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
  const all: unknown = await res.json();
  if (!Array.isArray(all)) throw new Error('Home Assistant sent something unexpected');
  for (const s of all) {
    const r = reading(s);
    if (r && want.has(r[0])) seen.set(...r);
  }
  return seen;
}

/** Home Assistant for the dawn rule. It only ever calls `cover.close_cover` / `cover.open_cover` on the linked cover, through the validated service allowlist (`IHomeAssistantService.callService`). */
@injectable()
export class CurtainHomeGateway implements ICurtainHomeGateway {
  constructor(
    @inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
  ) {}

  hasMainHome(): boolean {
    return mainConfigured();
  }

  configured(): boolean {
    return mainConfigured() || homesExist(this.database.open());
  }

  connect(dashboardId: number): ICurtainHomeLink | null {
    const db = this.database.open();
    const connectionId = homeOfPlan(db, dashboardId);
    if (connectionId === null && !mainConfigured()) return null;
    const home = resolveHaIn(db, connectionId);
    const fetchHa = this.ha.fetchOf(home);
    return {
      read: (ids) => readEntities(fetchHa, ids, home),
      command: (action, entity) =>
        this.ha.callService(
          {
            domain: 'cover',
            service: action === 'close' ? 'close_cover' : 'open_cover',
            entity_id: entity,
          },
          fetchHa,
        ),
    };
  }
}
