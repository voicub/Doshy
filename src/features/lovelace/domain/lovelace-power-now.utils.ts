import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';
import { getPath } from '@/features/lovelace/domain/lovelace-schema.utils';

// The maths of doshy-power-now: its settings read from the config, the colour of a power level (steps or a smooth blend), the in memory history of the last minutes, the day's
// maximum, the gauge scale and the cost per hour. Pure.

export type Level = { above: number; color: string };
export const DEFAULT_LEVELS: readonly Level[] = [
  { above: 0, color: '#34d399' },
  { above: 1500, color: '#fbbf24' },
  { above: 3500, color: '#f87171' },
];

export const POWER_LAYOUTS = ['number', 'ring'] as const;
export type PowerLayout = (typeof POWER_LAYOUTS)[number];
export const SPARK_STYLES = ['area', 'line', 'none'] as const;
export type SparkStyle = (typeof SPARK_STYLES)[number];
export type PowerUnit = 'auto' | 'W' | 'kW';

export type PowerNowConfig = {
  layout: PowerLayout;
  unit: PowerUnit;
  decimals?: number;
  minutes: number;
  spark: SparkStyle;
  showMax: boolean;
  levels: Level[];
  smooth: boolean;
  gaugeMax?: number;
  priceEntity?: string;
  price?: number;
  currency?: string;
  flows: { solar?: string; grid?: string; battery?: string };
  invertGrid: boolean;
  invertBattery: boolean;
  invert: boolean;
};

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

/** Level rows from the config, sorted by `above`; anything unusable is skipped, an empty list means the defaults. */
export function levelsOf(raw: unknown): Level[] {
  if (!Array.isArray(raw)) return [...DEFAULT_LEVELS];
  const rows = raw.flatMap((r): Level[] => {
    const above = num(getPath(r, 'above'));
    const color = str(getPath(r, 'color'));
    return above === undefined || !color ? [] : [{ above, color }];
  });
  return rows.length ? rows.sort((a, b) => a.above - b.above) : [...DEFAULT_LEVELS];
}

export function parsePowerNowConfig(cfg: Record<string, unknown>): PowerNowConfig {
  const pick = <T extends string>(v: unknown, all: readonly T[], d: T): T =>
    typeof v === 'string' && (all as readonly string[]).includes(v) ? (v as T) : d;
  return {
    layout: pick(cfg.layout, POWER_LAYOUTS, 'number'),
    unit: pick(cfg.unit, ['auto', 'W', 'kW'] as const, 'auto'),
    decimals:
      num(cfg.decimals) === undefined ? undefined : Math.round(clamp(num(cfg.decimals)!, 0, 4)),
    minutes: Math.round(clamp(num(cfg.minutes) ?? 30, 5, 240)),
    spark: pick(cfg.sparkline, SPARK_STYLES, 'area'),
    showMax: bool(cfg.show_max, true),
    levels: levelsOf(cfg.levels),
    smooth: bool(cfg.smooth_colors, true),
    gaugeMax: num(cfg.gauge_max) && num(cfg.gauge_max)! > 0 ? num(cfg.gauge_max) : undefined,
    priceEntity: str(cfg.price_entity),
    price: num(cfg.price),
    currency: str(cfg.currency),
    flows: {
      solar: str(cfg.solar_entity),
      grid: str(cfg.grid_entity),
      battery: str(cfg.battery_entity),
    },
    invertGrid: bool(cfg.grid_invert, false),
    invertBattery: bool(cfg.battery_invert, false),
    invert: bool(cfg.invert, false),
  };
}

type Rgb = [number, number, number];

/** `#rgb` or `#rrggbb` to numbers; null for anything else (names, variables, rgb()). */
export function hexRgb(color: string): Rgb | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const toHex = (c: Rgb): string =>
  `#${c
    .map((v) =>
      Math.round(clamp(v, 0, 255))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/**
 * The colour of a power: below the first level the first colour, then the colour of the last level reached. With `smooth` and hex colours it blends between neighbouring
 * levels in proportion to where the power lies between them; any other colour format keeps the steps.
 */
export function levelColor(w: number, levels: readonly Level[], smooth: boolean): string {
  const ls = levels.length ? levels : DEFAULT_LEVELS;
  const v = Number.isFinite(w) ? w : 0;
  let i = 0;
  for (let k = 0; k < ls.length; k++) if (v >= ls[k].above) i = k;
  const next = ls[i + 1];
  if (!smooth || !next || v < ls[i].above) return ls[i].color;
  const a = hexRgb(ls[i].color);
  const b = hexRgb(next.color);
  if (!a || !b) return ls[i].color;
  const t = clamp((v - ls[i].above) / (next.above - ls[i].above || 1), 0, 1);
  return toHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

export const MAX_HISTORY_POINTS = 720;
const MIN_GAP_MS = 1000;

/** The points of the last `windowMs` ending at `now`, oldest first, capped. */
export function windowed(
  points: readonly SeriesPoint[],
  now: number,
  windowMs: number,
  cap = MAX_HISTORY_POINTS,
): SeriesPoint[] {
  const from = now - windowMs;
  const kept = points.filter((p) => p.t >= from && p.t <= now && Number.isFinite(p.v));
  return kept.length > cap ? kept.slice(kept.length - cap) : kept;
}

/** A new list with a live reading added: a repeat of the last value inside a second is ignored, a time that goes backwards is ignored. */
export function appendPoint(
  points: readonly SeriesPoint[],
  p: SeriesPoint,
  cap = MAX_HISTORY_POINTS,
): SeriesPoint[] {
  if (!Number.isFinite(p.v) || !Number.isFinite(p.t)) return [...points];
  const last = points[points.length - 1];
  if (last && (p.t < last.t || (p.t - last.t < MIN_GAP_MS && p.v === last.v))) return [...points];
  const next = [...points, p];
  return next.length > cap ? next.slice(next.length - cap) : next;
}

/** The seed history plus what came live since, merged by time (live readings after the seed's last point win). */
export function mergeSeed(
  seed: readonly SeriesPoint[],
  live: readonly SeriesPoint[],
): SeriesPoint[] {
  const last = seed[seed.length - 1]?.t ?? -Infinity;
  return [...seed, ...live.filter((p) => p.t > last)];
}

/** The biggest value from `from` on, or null. */
export function maxSince(
  points: readonly SeriesPoint[],
  from: number,
): { t: number; v: number } | null {
  let best: SeriesPoint | null = null;
  for (const p of points) if (p.t >= from && (!best || p.v > best.v)) best = p;
  return best ? { t: best.t, v: best.v } : null;
}

export const startOfDay = (now: number): number => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const GAUGE_STEPS = [
  500, 1000, 1500, 2000, 3000, 4000, 5000, 6000, 8000, 10000, 12000, 15000, 20000, 25000, 30000,
  50000, 100000,
];

/** The top of the ring gauge in watts: the configured one, else the first round number above the day's maximum and the current power (at least 1000). */
export function gaugeMax(
  configured: number | undefined,
  dayMax: number | null,
  current: number,
): number {
  if (configured && configured > 0) return configured;
  const need = Math.max(1000, (dayMax ?? 0) * 1.25, Math.abs(current) * 1.25);
  return GAUGE_STEPS.find((s) => s >= need) ?? Math.ceil(need / 10000) * 10000;
}

/** 0..1 of the gauge. */
export const gaugeFraction = (w: number, max: number): number =>
  max > 0 ? clamp(Math.abs(w) / max, 0, 1) : 0;

/** Cost of running at `w` for an hour at `pricePerKwh`; null without a usable price. */
export function costPerHour(w: number, pricePerKwh: number | null | undefined): number | null {
  if (
    pricePerKwh === null ||
    pricePerKwh === undefined ||
    !Number.isFinite(pricePerKwh) ||
    !Number.isFinite(w)
  )
    return null;
  return (Math.max(0, w) / 1000) * pricePerKwh;
}

/** A cost with its currency: `0.41 EUR/h`; small costs get more decimals so they do not show as zero. */
export function costText(cost: number, currency = '', locale?: string): string {
  const d = cost >= 10 ? 1 : cost >= 0.1 ? 2 : 3;
  let n: string;
  try {
    n = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 0,
      maximumFractionDigits: d,
    }).format(cost);
  } catch {
    n = String(+cost.toFixed(d));
  }
  return `${n}${currency ? ` ${currency}` : ''}/h`;
}
