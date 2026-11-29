import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import type { IReplayHistoryGateway } from '@/features/replay/domain/replay-history.gateway.interface';
import { historyPaths, shapeReplay } from '@/features/replay/domain/replay-history.utils';
import type { ReplayHours, ReplayWire } from '@/features/replay/domain/timeline.utils';

const CACHE_MS = 120_000;
const CACHE_MAX = 6; // a few entity lists x two spans: each answer can be a megabyte
const HA_TIMEOUT_MS = 30_000; // a week of a hundred entities takes Home Assistant's recorder a while
const HOUR_MS = 3_600_000;

@injectable()
export class ReplayHistoryGateway implements IReplayHistoryGateway {
  private readonly cache = ttlCache<ReplayWire>(CACHE_MS, CACHE_MAX);

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  load(home: HaHome, entities: string[], hours: ReplayHours): Promise<ReplayWire> {
    const key = `${home.id}|${[...entities].sort().join(',')}|${hours}`;
    return this.cache.get(key, () => this.fetch(home, entities, hours));
  }

  private async fetch(home: HaHome, entities: string[], hours: ReplayHours): Promise<ReplayWire> {
    const to = Date.now();
    const from = to - hours * HOUR_MS;
    const fetchHa = this.ha.fetchOf(home);
    // one query with attributes (lights, covers, climate...) and one without (the rest), asked together
    const answers = await Promise.all(
      historyPaths(entities, from, to).map(async (path) => {
        const res = await fetchHa(path, { signal: AbortSignal.timeout(HA_TIMEOUT_MS) });
        if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
        const body: unknown = await res.json();
        return body;
      }),
    );
    return shapeReplay(answers, entities, from, to, hours);
  }
}
