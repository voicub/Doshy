import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { HaFetch, HaHome, IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache, type TtlCache } from '@/core/utils/ttl-cache.utils';
import { sourceText } from '@/features/advisor/domain/advisor-text.utils';
import type { IAdvisorHomeGateway } from '@/features/advisor/domain/advisor-home.gateway.interface';

const TTL_MS = 30 * 60_000;
const MAX_ENTRIES = 16;
const FORECASTS = 'services/weather/get_forecasts?return_response';

/** Home Assistant reads for the advisor. Answers are kept 30 minutes per fetch function (that is, per home), 16 requests at most. */
@injectable()
export class AdvisorHomeGateway implements IAdvisorHomeGateway {
  private readonly caches = new WeakMap<HaFetch, TtlCache<string>>();

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  config(home: HaHome): Promise<unknown> {
    return this.json(home, 'config');
  }

  states(home: HaHome): Promise<unknown> {
    return this.json(home, 'states');
  }

  forecasts(home: HaHome, entity: string): Promise<unknown> {
    return this.json(home, FORECASTS, { method: 'POST', body: JSON.stringify({ entity_id: entity, type: 'hourly' }) });
  }

  /** The clock of the caches; a test overrides it. */
  protected now(): number {
    return Date.now();
  }

  private async json(home: HaHome, path: string, init?: RequestInit): Promise<unknown> {
    const fetchHa = this.ha.fetchOf(home);
    let cache = this.caches.get(fetchHa);
    if (!cache) {
      cache = ttlCache<string>(TTL_MS, MAX_ENTRIES, () => this.now());
      this.caches.set(fetchHa, cache);
    }
    return JSON.parse(await cache.get(path + (init?.body ?? ''), async () => sourceText(await fetchHa(path, init))));
  }
}
