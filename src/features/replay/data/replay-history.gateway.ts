import { inject, injectable, optional } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import type { IReplayHistoryGateway } from '@/features/replay/domain/replay-history.gateway.interface';
import { capEvents, historyPaths, shapeReplay } from '@/features/replay/domain/replay-history.utils';
import { wantsOlderNumbers, withOlderNumbers } from '@/features/replay/domain/replay-older.utils';
import type { ReplayHours, ReplayWire } from '@/features/replay/domain/timeline.utils';
import type { ISeriesGateway } from '@/features/time-machine/domain/series.gateway.interface';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

const CACHE_MS = 120_000;
const CACHE_MAX = 6; // a few entity lists x three spans: each answer can be a megabyte
const HA_TIMEOUT_MS = 30_000; // a week of a hundred entities takes Home Assistant's recorder a while
const HOUR_MS = 3_600_000;
/** Buckets of the statistics request: one per half hour over 30 days. */
const OLDER_POINTS = 720;
/** The most sensors asked for long-term statistics in one replay. */
const OLDER_MAX = 40;

@injectable()
export class ReplayHistoryGateway implements IReplayHistoryGateway {
  private readonly cache = ttlCache<ReplayWire>(CACHE_MS, CACHE_MAX);

  constructor(
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(TIME_MACHINE_TYPES.SeriesGateway) @optional() private readonly series?: ISeriesGateway,
  ) {}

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
    const wire = shapeReplay(answers, entities, from, to, hours);
    return hours === 720 ? this.withOlder(home, entities, wire) : wire;
  }

  /** The 30 day span: numbers older than the recorder from the long-term statistics. The statistics are a bonus: any failure leaves the recorder's own answer. */
  private async withOlder(home: HaHome, entities: string[], wire: ReplayWire): Promise<ReplayWire> {
    if (!this.series) return wire;
    const ids = wantsOlderNumbers(wire, entities).slice(0, OLDER_MAX);
    if (!ids.length) return wire;
    try {
      const older = await this.series.load(home, ids, wire.from, wire.to, OLDER_POINTS);
      const merged = withOlderNumbers(wire, older.series);
      capEvents(merged.entities); // the older numbers count against the same limits
      return merged;
    } catch {
      return wire;
    }
  }
}
