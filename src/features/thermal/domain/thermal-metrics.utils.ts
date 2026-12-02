// What each Rooms-layer metric is called, its unit, the readings that are glitches, and the colour range. The five climate metrics reuse the heat map's definitions
// (src/features/live/domain/heatmap.utils.ts); occupancy and power are added here. Pure.
import { METRICS, rangeFor, formatHeat, isHeatSensor } from '@/features/live/domain/heatmap.utils';
import type { ResolvedThermal, ThermalMetric } from './thermal.model';

export { isHeatSensor };

export type Aggregate = 'mean' | 'min' | 'max' | 'above' | 'below';
export const AGGREGATES: readonly Aggregate[] = ['mean', 'min', 'max', 'above', 'below'];
export type RangeKey = 'now' | '24h' | '7d' | '30d';
export const RANGES: readonly RangeKey[] = ['now', '24h', '7d', '30d'];
export const RANGE_HOURS: Record<Exclude<RangeKey, 'now'>, number> = {
  '24h': 24,
  '7d': 168,
  '30d': 720,
};
export const RANGE_LABEL: Record<RangeKey, string> = {
  now: 'Now',
  '24h': '24 hours',
  '7d': '7 days',
  '30d': '30 days',
};

type Def = {
  label: string;
  short: string;
  /** Unit of the value that is coloured (before an aggregate turns it into a percentage). */
  unit: string;
  /** Readings outside this are glitches. */
  valid: readonly [number, number];
  /** Has a comfort band, so "time above" and "time below" make sense. */
  band: boolean;
  /** A reading may hold this long before it counts as a gap, in hours. */
  holdH: number;
};

export const THERMAL_DEFS: Record<ThermalMetric, Def> = {
  temperature: {
    label: METRICS.temperature.label,
    short: METRICS.temperature.short,
    unit: '°C',
    valid: METRICS.temperature.valid,
    band: true,
    holdH: 6,
  },
  humidity: {
    label: METRICS.humidity.label,
    short: METRICS.humidity.short,
    unit: '%',
    valid: METRICS.humidity.valid,
    band: true,
    holdH: 6,
  },
  co2: {
    label: 'CO2',
    short: 'CO2',
    unit: 'ppm',
    valid: METRICS.co2.valid,
    band: true,
    holdH: 3,
  },
  light: {
    label: 'Light',
    short: 'Light',
    unit: 'lx',
    valid: METRICS.light.valid,
    band: false,
    holdH: 3,
  },
  noise: {
    label: 'Noise',
    short: 'Noise',
    unit: 'dB',
    valid: METRICS.noise.valid,
    band: false,
    holdH: 3,
  },
  occupancy: {
    label: 'Occupancy',
    short: 'People',
    unit: '%',
    valid: [0, 100],
    band: false,
    holdH: 24,
  },
  power: { label: 'Power', short: 'Power', unit: 'W', valid: [0, 50_000], band: false, holdH: 1 },
};

/** The low and high end of a metric's comfort band (undefined ends: no band). */
export function bandOf(
  metric: ThermalMetric,
  comfort: ResolvedThermal['comfort'],
): { lo?: number; hi?: number } | undefined {
  switch (metric) {
    case 'temperature':
      return { lo: comfort.tempMin, hi: comfort.tempMax };
    case 'humidity':
      return { lo: comfort.humMin, hi: comfort.humMax };
    case 'co2':
      return { hi: comfort.co2Max };
    default:
      return undefined;
  }
}

/** Aggregates that exist for a metric: the band ones only where there is a band, occupancy is always its share of time. */
export function aggregatesFor(metric: ThermalMetric): readonly Aggregate[] {
  if (metric === 'occupancy') return ['mean'];
  const band = THERMAL_DEFS[metric].band;
  return AGGREGATES.filter((a) => band || (a !== 'above' && a !== 'below'));
}

/** The unit of what is coloured: percent for "time above / below" and for occupancy, else the metric's own. */
export const unitOf = (metric: ThermalMetric, agg: Aggregate): string =>
  agg === 'above' || agg === 'below' ? '%' : THERMAL_DEFS[metric].unit;

const niceCeil = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return p * ([1, 2, 5, 10].find((m) => m * p >= v) ?? 10);
};

/** The colour range [low, high] for the values shown. Percentages are 0..100, power starts at 0, the rest follow the heat map's ranges. */
export function legendRange(
  metric: ThermalMetric,
  agg: Aggregate,
  values: readonly number[],
): [number, number] {
  if (agg === 'above' || agg === 'below' || metric === 'occupancy') return [0, 100];
  if (metric === 'power') return [0, niceCeil(Math.max(100, ...values))];
  return rangeFor(metric, values);
}

/** "21.4 °C", "62 %", "1.2 kW". */
export function formatThermal(metric: ThermalMetric, agg: Aggregate, v: number): string {
  if (agg === 'above' || agg === 'below' || metric === 'occupancy') return `${Math.round(v)} %`;
  if (metric === 'power') return v >= 1000 ? `${(v / 1000).toFixed(1)} kW` : `${Math.round(v)} W`;
  return formatHeat(metric, v);
}

export const aggregateLabel = (agg: Aggregate, metric: ThermalMetric): string => {
  if (metric === 'occupancy') return 'Time occupied';
  switch (agg) {
    case 'mean':
      return 'Average';
    case 'min':
      return 'Lowest';
    case 'max':
      return 'Highest';
    case 'above':
      return 'Time above comfort';
    case 'below':
      return 'Time below comfort';
  }
};
