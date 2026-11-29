import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import type { IHistoryGateway } from '@/features/live/domain/history.gateway.interface';
import type { HistoryResult } from '@/features/live/domain/history.repository.interface';
import { parseHistory } from '@/features/live/domain/stats.utils';

const CACHE_MS = 30_000;
const CACHE_MAX = 60;
const HA_TIMEOUT_MS = 30_000; // a week of 24 entities can take Home Assistant's recorder a while
const HOUR_MS = 3_600_000;

@injectable()
export class HistoryGateway implements IHistoryGateway {
  private readonly cache = ttlCache<HistoryResult>(CACHE_MS, CACHE_MAX);

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  load(
    home: HaHome,
    entities: string[],
    attrs: string[],
    hours: number,
    points: number,
  ): Promise<HistoryResult> {
    const key = `${home.id}|${[...entities].sort().join(',')}|${[...attrs].sort().join(',')}|${hours}|${points}`;
    return this.cache.get(key, () => this.fetch(home, entities, attrs, hours, points));
  }

  private async fetch(
    home: HaHome,
    entities: string[],
    attrs: string[],
    hours: number,
    points: number,
  ): Promise<HistoryResult> {
    const to = Date.now();
    const from = to - hours * HOUR_MS;
    const q = new URLSearchParams({
      end_time: new Date(to).toISOString(),
      significant_changes_only: '0',
    });
    // filter_entity_id keeps its literal commas (ids are validated by parseHistoryQuery); minimal_response/no_attributes are bare flags
    let url = `history/period/${new Date(from).toISOString()}?filter_entity_id=${entities.join(',')}&minimal_response&${q}`;
    if (!attrs.length) url += '&no_attributes';
    const res = await this.ha.fetchOf(home)(url, { signal: AbortSignal.timeout(HA_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
    return { from, to, series: parseHistory(await res.json(), from, to, points, attrs) };
  }
}
