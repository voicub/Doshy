import { inject, injectable } from 'inversify';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { guardedCache } from '@/core/services/home-assistant/ha-guarded-cache.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { isRecord } from '@/core/utils/guards.utils';
import type {
  AreasPayload,
  IHaAreasGateway,
} from '@/features/devices/domain/ha-areas.gateway.interface';

/**
 * HA's REST API has no area endpoint (areas live in the websocket registry), but the template API can read them:
 * `areas()` lists ids, `area_name(id)` the label and `area_entities(id)` every entity in the area, including entities
 * that inherit it from their device. The Jinja below emits one JSON array; areas with no entities yield `[]`.
 */
const TEMPLATE =
  '{% set ns = namespace(o=[]) %}' +
  "{% for a in areas() %}{% set ns.o = ns.o + [{'id': a, 'name': area_name(a), 'entities': area_entities(a)}] %}{% endfor %}" +
  '{{ ns.o | tojson }}';

/** The payload from the rows the template answers; a row that is not an area is skipped. */
export function areasFromRows(rows: unknown): AreasPayload {
  const data: AreasPayload = { areas: [], entityArea: {} };
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!isRecord(row) || typeof row.id !== 'string' || !Array.isArray(row.entities)) continue;
    data.areas.push({ id: row.id, name: typeof row.name === 'string' ? row.name : row.id });
    for (const e of row.entities) if (typeof e === 'string') data.entityArea[e] = row.id;
  }
  return data;
}

@injectable()
export class HaAreasGateway implements IHaAreasGateway {
  // Rendering the template walks every area and entity inside Home Assistant: browsers asking together share one render, and while Home Assistant is busy the last list (areas hardly ever change) is served. One entry per home.
  private readonly cache = guardedCache<AreasPayload>({
    name: 'areas',
    ttlMs: 60_000,
    staleMaxMs: 30 * 60_000,
    maxEntries: MAX_HOMES + 1,
  });

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  async read(home: HaHome): Promise<AreasPayload> {
    return (await this.cache.get(home.id, () => this.load(home))).value;
  }

  private async load(home: HaHome): Promise<AreasPayload> {
    const res = await this.ha.fetchOf(home)('template', {
      method: 'POST',
      body: JSON.stringify({ template: TEMPLATE }),
    });
    if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
    return areasFromRows(JSON.parse(await res.text()));
  }
}
