import {
  bucketEnergy,
  energyDeltas,
  kwhPerUnit,
  sumSeries,
} from '@/features/lovelace/domain/lovelace-energy-stats-change.utils';
import {
  bucketsOf,
  grainOf,
  isCurrent,
  periodAt,
  periodEnd,
  periodKey,
  shiftPeriod,
  WEEK_STARTS,
  type StatsBucket,
  type StatsPeriod,
  type StatsUnit,
  type WeekStart,
} from '@/features/lovelace/domain/lovelace-energy-stats-period.utils';
import {
  allStatIds,
  resolveSources,
  type SourcesConfig,
  type StatsSources,
} from '@/features/lovelace/domain/lovelace-energy-stats-sources.utils';
import type { EnergyPrefsModel } from '@/features/lovelace/domain/lovelace-energy-prefs.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';
import { fetchEnergyPrefs } from '@/features/lovelace/presentation/energy-prefs.runtime';
import {
  fetchStatisticMetadata,
  fetchStatistics,
} from '@/features/lovelace/presentation/history.runtime';

// What the energy statistics cards share at run time: reading the statistics of a period into kWh per bucket for every source, the Energy dashboard preferences, and `StatsFeed`,
// the small state machine that keeps "which period am I showing, and is its data here yet" (period, stepping, zooming into a bar, loading, refreshing the current period).

export type StatsSeries = {
  period: StatsPeriod;
  buckets: StatsBucket[];
  solar: number[];
  gridImport: number[];
  gridExport: number[];
  batteryOut: number[];
  batteryIn: number[];
  devices: { id: string; name?: string; values: number[] }[];
};

const unitFactors = new Map<string, number>();

/** kWh in one unit of each statistic: from the recorder's metadata, else the entity's own unit; remembered. */
async function factorsOf(hass: Hass, ids: readonly string[]): Promise<void> {
  const missing = ids.filter((id) => !unitFactors.has(id));
  if (!missing.length) return;
  try {
    const meta = await fetchStatisticMetadata(hass, missing);
    for (const id of missing)
      unitFactors.set(
        id,
        kwhPerUnit(
          meta[id]?.unit ?? (hass.states[id]?.attributes.unit_of_measurement as string | undefined),
        ),
      );
  } catch {
    for (const id of missing)
      unitFactors.set(
        id,
        kwhPerUnit(hass.states[id]?.attributes.unit_of_measurement as string | undefined),
      );
  }
}

const EMPTY = (period: StatsPeriod): StatsSeries => {
  const buckets = bucketsOf(period);
  const zero = () => new Array<number>(buckets.length).fill(0);
  return {
    period,
    buckets,
    solar: zero(),
    gridImport: zero(),
    gridExport: zero(),
    batteryOut: zero(),
    batteryIn: zero(),
    devices: [],
  };
};

/** The energy of every source of a period, in kWh per bucket (hours of a day, days of a week or month, months of a year). */
export async function loadSeries(
  hass: Hass,
  sources: StatsSources,
  period: StatsPeriod,
): Promise<StatsSeries> {
  const ids = allStatIds(sources);
  const base = EMPTY(period);
  if (!ids.length) return base;
  await factorsOf(hass, ids);
  const answer = await fetchStatistics(
    hass,
    ids,
    period.start,
    periodEnd(period),
    grainOf(period.unit),
    ['change', 'sum', 'state'],
  );
  const one = (id: string): number[] =>
    bucketEnergy(energyDeltas(answer, id), base.buckets).map((v) => v * (unitFactors.get(id) ?? 1));
  const group = (list: readonly string[]): number[] =>
    sumSeries(list.map(one), base.buckets.length);
  return {
    ...base,
    solar: group(sources.solar),
    gridImport: group(sources.gridImport),
    gridExport: group(sources.gridExport),
    batteryOut: group(sources.batteryOut),
    batteryIn: group(sources.batteryIn),
    devices: sources.devices.map((d) => ({ id: d.id, name: d.name, values: one(d.id) })),
  };
}

// ---- the feed -----------------------------------------------------------------------------------------------------------------------

type Entry = { series: StatsSeries | null; failed: boolean; at: number };
/** a statistics refresh for the current period: the cache of the runtime lives five minutes, so this is when new numbers can exist */
const REFRESH_MS = 5 * 60_000;
const RETRY_MS = 30_000;
const KEEP = 14;

export type FeedConfig = SourcesConfig & { period?: StatsUnit; first_weekday?: WeekStart };

export class StatsFeed {
  period: StatsPeriod;
  /** the periods zoomed out of, last = the one to go back to */ readonly trail: StatsPeriod[] = [];
  prefs: EnergyPrefsModel | null | undefined;
  private readonly entries = new Map<string, Entry>();
  private readonly loading = new Set<string>();
  private prefsLoading = false;
  private weekStart = 1;

  constructor(
    private readonly changed: () => void,
    unit: StatsUnit = 'day',
    firstWeekday = 1,
  ) {
    this.weekStart = firstWeekday;
    this.period = periodAt(unit, Date.now(), firstWeekday);
  }

  /** The card's config changed: start over on the configured unit (or keep the user's place when only other settings changed). */
  reset(unit: StatsUnit, weekStart: WeekStart | undefined): void {
    this.weekStart = WEEK_STARTS[weekStart ?? 'monday'];
    this.trail.length = 0;
    this.period = periodAt(unit, Date.now(), this.weekStart);
    this.entries.clear();
    this.loading.clear();
  }

  setUnit(unit: StatsUnit): void {
    this.trail.length = 0;
    this.period = periodAt(unit, Date.now(), this.weekStart);
    this.changed();
  }

  step(n: number): void {
    this.period = shiftPeriod(this.period, n);
    this.changed();
  }

  today(): void {
    this.trail.length = 0;
    this.period = periodAt(this.period.unit, Date.now(), this.weekStart);
    this.changed();
  }

  zoomTo(target: StatsPeriod): void {
    this.trail.push(this.period);
    this.period = target;
    this.changed();
  }

  back(): void {
    const prev = this.trail.pop();
    if (prev) this.period = prev;
    this.changed();
  }

  /** Loads the Energy dashboard preferences once when the card may use them. */
  ensurePrefs(hass: Hass, mode: string | undefined): void {
    if (mode === 'manual' || this.prefs !== undefined || this.prefsLoading) return;
    this.prefsLoading = true;
    void fetchEnergyPrefs(hass).then((p) => {
      this.prefs = p;
      this.prefsLoading = false;
      this.changed();
    });
  }

  sources(cfg: SourcesConfig): StatsSources {
    return resolveSources(cfg, this.prefs ?? null);
  }

  /** The loaded series of a period, asking for it when it is missing or (for the running period) stale. Never blocks: returns what is there. */
  get(
    hass: Hass,
    sources: StatsSources,
    period: StatsPeriod,
  ): { series: StatsSeries | null; loading: boolean; failed: boolean } {
    const key = `${JSON.stringify(sources)}|${periodKey(period)}`;
    const entry = this.entries.get(key);
    const age = entry ? Date.now() - entry.at : Infinity;
    const stale =
      !entry ||
      (entry.failed && age > RETRY_MS) ||
      (isCurrent(period, Date.now()) && age > REFRESH_MS);
    if (stale && !this.loading.has(key)) this.fetch(hass, sources, period, key);
    return {
      series: entry?.series ?? null,
      loading: this.loading.has(key) || !entry,
      failed: !!entry?.failed && !entry.series,
    };
  }

  private fetch(hass: Hass, sources: StatsSources, period: StatsPeriod, key: string): void {
    this.loading.add(key);
    void loadSeries(hass, sources, period)
      .then((series) => this.entries.set(key, { series, failed: false, at: Date.now() }))
      .catch((e: unknown) => {
        console.error('doshy: energy statistics failed', e);
        this.entries.set(key, {
          series: this.entries.get(key)?.series ?? null,
          failed: true,
          at: Date.now(),
        });
      })
      .finally(() => {
        this.loading.delete(key);
        while (this.entries.size > KEEP) {
          const oldest = this.entries.keys().next().value;
          if (oldest === undefined) break;
          this.entries.delete(oldest);
        }
        this.changed();
      });
  }
}
