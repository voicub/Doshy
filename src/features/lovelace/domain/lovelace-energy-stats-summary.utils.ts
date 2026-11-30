import type { BucketEnergy } from '@/features/lovelace/domain/lovelace-energy-stats-bars.utils';
import {
  allocateFlows,
  selfConsumption,
  selfSufficiency,
  sumFlows,
  type Flows,
} from '@/features/lovelace/domain/lovelace-energy-stats-flows.utils';
import { deltaPercent } from '@/features/lovelace/domain/lovelace-energy-stats-metrics.utils';

// From the energy of every bucket of a period to what the cards show: the flows of each bucket, the totals, the self-sufficiency and self-consumption of the whole period, and the
// comparison with the previous one. Pure.

export type EnergySeriesLike = {
  solar: readonly number[];
  gridImport: readonly number[];
  gridExport: readonly number[];
  batteryOut: readonly number[];
  batteryIn: readonly number[];
};

export type Totals = {
  home: number;
  solar: number;
  gridImport: number;
  gridExport: number;
  batteryOut: number;
  batteryIn: number;
};
export type StatsSummary = {
  buckets: BucketEnergy[];
  totals: Totals;
  flows: Flows;
  selfSufficiency: number | null;
  selfConsumption: number | null;
};

const at = (a: readonly number[], i: number): number =>
  Number.isFinite(a[i]) ? Math.max(0, a[i]) : 0;
const total = (a: readonly number[]): number =>
  a.reduce((s, v) => s + (Number.isFinite(v) ? Math.max(0, v) : 0), 0);

export function summarize(series: EnergySeriesLike, length: number): StatsSummary {
  const buckets: BucketEnergy[] = Array.from({ length }, (_, i) => {
    const b = {
      gridImport: at(series.gridImport, i),
      gridExport: at(series.gridExport, i),
      solar: at(series.solar, i),
      batteryOut: at(series.batteryOut, i),
      batteryIn: at(series.batteryIn, i),
    };
    return { ...b, flows: allocateFlows(b) };
  });
  const flows = sumFlows(buckets.map((b) => b.flows));
  return {
    buckets,
    flows,
    totals: {
      home: flows.home,
      solar: total(series.solar),
      gridImport: total(series.gridImport),
      gridExport: total(series.gridExport),
      batteryOut: total(series.batteryOut),
      batteryIn: total(series.batteryIn),
    },
    selfSufficiency: selfSufficiency(flows),
    selfConsumption: selfConsumption(flows),
  };
}

export const DELTA_METRICS = ['consumption', 'solar', 'import', 'export'] as const;
export type DeltaMetric = (typeof DELTA_METRICS)[number];

/** Whether a rise of this metric is good news (more solar, more export) or bad (more consumption, more import). */
export const risingIsGood = (m: DeltaMetric): boolean => m === 'solar' || m === 'export';

/** The sum of a metric over the first `upTo` buckets (all of them when omitted). */
export function metricUpTo(s: StatsSummary, metric: DeltaMetric, upTo = s.buckets.length): number {
  let sum = 0;
  for (const b of s.buckets.slice(0, Math.max(0, upTo))) {
    sum +=
      metric === 'consumption'
        ? b.flows.home
        : metric === 'solar'
          ? b.solar
          : metric === 'import'
            ? b.gridImport
            : b.gridExport;
  }
  return sum;
}

/** The change against the previous period, like for like: while the current period is still running, the previous one is cut after the same number of buckets. */
export function comparePeriods(
  cur: StatsSummary,
  prev: StatsSummary,
  metric: DeltaMetric,
  elapsed: number,
): { pct: number | null; current: number; previous: number } {
  const current = metricUpTo(cur, metric, elapsed);
  const previous = metricUpTo(prev, metric, elapsed);
  return { pct: deltaPercent(current, previous), current, previous };
}
