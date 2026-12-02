import { inject, injectable } from 'inversify';
import { HaWebSocket, allowHome } from '@/core/services/home-assistant/ha-server.utils';
import { wsCommand } from '@/core/services/home-assistant/ha-ws-command.utils';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaHome,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import type { ISeriesGateway } from '@/features/time-machine/domain/series.gateway.interface';
import type { EntitySeries, SeriesBundle } from '@/features/time-machine/domain/series.model';
import {
  historyPaths,
  readHistory,
  shapeSeries,
  type EntityRows,
} from '@/features/time-machine/domain/series-shape.utils';
import {
  needsStatistics,
  parseStatisticUnits,
  parseStatistics,
  statisticsCommands,
  statisticsEnd,
  type StatsAnswer,
} from '@/features/time-machine/domain/series-statistics.utils';

const CACHE_MS = 30_000;
const CACHE_MAX = 40;
const MINUTE_MS = 60_000;
const HA_TIMEOUT_MS = 30_000; // a month of forty entities takes the recorder a while
const WS_TIMEOUT_MS = 20_000;
const FAILURE = 'Home Assistant could not read its long-term statistics';

@injectable()
export class SeriesGateway implements ISeriesGateway {
  private readonly cache = ttlCache<SeriesBundle>(CACHE_MS, CACHE_MAX);

  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  load(
    home: HaHome,
    entities: string[],
    from: number,
    to: number,
    points: number,
  ): Promise<SeriesBundle> {
    // the window is cut to the minute for the key only: a window that ends "now" would never repeat otherwise
    const key = `${home.id}|${[...entities].sort().join(',')}|${Math.floor(from / MINUTE_MS)}|${Math.floor(to / MINUTE_MS)}|${points}`;
    return this.cache.get(key, () => this.fetch(home, entities, from, to, points));
  }

  private async fetch(
    home: HaHome,
    keys: string[],
    from: number,
    to: number,
    points: number,
  ): Promise<SeriesBundle> {
    const ids = [...new Set(keys.map((k) => k.split('|')[0]))];
    const withAttrs = new Set(keys.filter((k) => k.includes('|')).map((k) => k.split('|')[0]));
    const fetchHa = this.ha.fetchOf(home);
    const answers = await Promise.all(
      historyPaths(ids, withAttrs, from, to).map(async (path) => {
        const res = await fetchHa(path, { signal: AbortSignal.timeout(HA_TIMEOUT_MS) });
        if (!res.ok) throw new Error(`Home Assistant HTTP ${res.status}`);
        const body: unknown = await res.json();
        return body;
      }),
    );
    const history = readHistory(answers, new Set(ids), from, to);
    const stats = await this.statistics(home, keys, history, from, to);
    const series: Record<string, EntitySeries> = {};
    for (const key of keys) {
      const id = key.split('|')[0];
      const one = shapeSeries(
        key,
        history.get(id),
        stats.spans.has(key) ? { spans: stats.spans.get(key) ?? [], unit: stats.units.get(key) } : undefined,
        from,
        to,
        points,
      );
      if (one) series[key] = one;
    }
    return { from, to, series };
  }

  /** Long-term statistics for what the recorder no longer keeps. A failure (a sensor without a state_class, no recorder statistics, the socket) leaves those keys as the recorder shows them. */
  private async statistics(
    home: HaHome,
    keys: string[],
    history: Map<string, EntityRows>,
    from: number,
    to: number,
  ): Promise<StatsAnswer> {
    const out: StatsAnswer = { spans: new Map(), units: new Map() };
    const ids = needsStatistics(keys, history, from, Date.now());
    if (!ids.length) return out;
    const cmd = statisticsCommands(ids, from, statisticsEnd(ids, history, to));
    try {
      await allowHome(home);
      const ask = (command: Record<string, unknown>) =>
        wsCommand(home.baseUrl, home.token, HaWebSocket, command, FAILURE, WS_TIMEOUT_MS);
      const [during, meta] = await Promise.allSettled([ask(cmd.during), ask(cmd.metadata)]);
      if (during.status === 'fulfilled') out.spans = parseStatistics(during.value, from);
      if (meta.status === 'fulfilled') out.units = parseStatisticUnits(meta.value);
    } catch {
      /* the host is not allowed: no statistics */
    }
    return out;
  }
}
