import { fractionOf } from '@/features/lovelace/domain/lovelace-gauge-arc.utils';

// Colour zones of a gauge (segments with from, to and colour), gradients between stops, presets, and the thresholds of a stat tile. Pure.

export type Zone = { from: number; to: number; color: string };
export type ColorStop = { offset: number; color: string };

const num = (v: unknown): number | null => {
  if (typeof v === 'boolean' || v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** Zones from config rows `{ from, to, color }`. A missing `from` is the previous `to` (or min), a missing `to` is the next `from` (or max). Rows without a colour or with no width are dropped; the rest is sorted and clamped to min..max. */
export function parseZones(raw: unknown, min: number, max: number): Zone[] {
  if (!Array.isArray(raw) || !(max > min)) return [];
  const rows = raw.flatMap((r: unknown) => {
    if (!r || typeof r !== 'object') return [];
    const o = r as Record<string, unknown>;
    const color = typeof o.color === 'string' ? o.color.trim() : '';
    return color ? [{ from: num(o.from), to: num(o.to), color }] : [];
  });
  const out: Zone[] = [];
  rows.forEach((r, i) => {
    const from = r.from ?? (i > 0 ? (rows[i - 1].to ?? rows[i - 1].from) : null) ?? min;
    const to = r.to ?? rows[i + 1]?.from ?? max;
    const a = Math.max(min, Math.min(from, to));
    const b = Math.min(max, Math.max(from, to));
    if (b > a) out.push({ from: a, to: b, color: r.color });
  });
  return out.sort((x, y) => x.from - y.from);
}

type PresetBand = { upTo: number; color: string };
const GREEN = '#3ddc84';
const AMBER = '#ffb020';
const RED = '#ff5d5d';
const BLUE = '#4aa8ff';
export const ZONE_PRESETS: Record<string, readonly PresetBand[]> = {
  'green-red': [
    { upTo: 0.6, color: GREEN },
    { upTo: 0.85, color: AMBER },
    { upTo: 1, color: RED },
  ],
  'red-green': [
    { upTo: 0.2, color: RED },
    { upTo: 0.5, color: AMBER },
    { upTo: 1, color: GREEN },
  ],
  'blue-red': [
    { upTo: 0.34, color: BLUE },
    { upTo: 0.67, color: AMBER },
    { upTo: 1, color: RED },
  ],
  'green-amber-green': [
    { upTo: 0.25, color: AMBER },
    { upTo: 0.75, color: GREEN },
    { upTo: 1, color: AMBER },
  ],
};
export const ZONE_PRESET_NAMES = Object.keys(ZONE_PRESETS);

/** The zones of a preset spread over min..max (none for an unknown preset or an empty range). */
export function presetZones(name: string | undefined, min: number, max: number): Zone[] {
  const bands = name ? ZONE_PRESETS[name] : undefined;
  if (!bands || !(max > min)) return [];
  let from = 0;
  return bands.map((b) => {
    const z = { from: min + from * (max - min), to: min + b.upTo * (max - min), color: b.color };
    from = b.upTo;
    return z;
  });
}

/** The zone a value is in (from inclusive, to exclusive; the last zone includes its end). */
export function zoneAt(zones: readonly Zone[], v: number): Zone | undefined {
  if (!Number.isFinite(v)) return undefined;
  const hit = zones.find((z) => v >= z.from && v < z.to);
  const last = zones[zones.length - 1];
  return hit ?? (last && v === last.to ? last : undefined);
}

/** Zones as fractions of the range, for drawing. */
export const zoneFractions = (
  zones: readonly Zone[],
  min: number,
  max: number,
): { f0: number; f1: number; color: string }[] =>
  zones.map((z) => ({
    f0: fractionOf(z.from, min, max),
    f1: fractionOf(z.to, min, max),
    color: z.color,
  }));

/** Gradient stops from zones: each zone's colour at its start, the last colour again at the end. */
export function gradientStops(zones: readonly Zone[], min: number, max: number): ColorStop[] {
  if (!zones.length) return [];
  const stops = zones.map((z) => ({ offset: fractionOf(z.from, min, max), color: z.color }));
  if (stops[0].offset > 0) stops.unshift({ offset: 0, color: stops[0].color });
  const end = zones[zones.length - 1];
  stops.push({ offset: 1, color: end.color });
  return stops;
}

/** `#rgb`, `#rrggbb` or `rgb(r, g, b)` as numbers; null for anything else (a CSS variable, a named colour). */
export function parseColor(css: string): [number, number, number] | null {
  const s = css.trim().toLowerCase();
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  if (short)
    return [short[1], short[2], short[3]].map((h) => parseInt(h + h, 16)) as [
      number,
      number,
      number,
    ];
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/.exec(s);
  if (long)
    return [long[1], long[2], long[3]].map((h) => parseInt(h, 16)) as [number, number, number];
  const fn = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/.exec(s);
  return fn
    ? ([Number(fn[1]), Number(fn[2]), Number(fn[3])].map((c) => Math.min(255, Math.round(c))) as [
        number,
        number,
        number,
      ])
    : null;
}

/** The colour at a fraction of a gradient: blended between the neighbouring stops when both are plain colours, else the nearer stop. */
export function colorAtFraction(stops: readonly ColorStop[], f: number): string {
  if (!stops.length) return '';
  const x = Math.min(1, Math.max(0, Number.isFinite(f) ? f : 0));
  const sorted = [...stops].sort((a, b) => a.offset - b.offset);
  if (x <= sorted[0].offset) return sorted[0].color;
  const last = sorted[sorted.length - 1];
  if (x >= last.offset) return last.color;
  const i = sorted.findIndex((s) => s.offset >= x);
  const a = sorted[i - 1];
  const b = sorted[i];
  const t = (x - a.offset) / (b.offset - a.offset || 1);
  const ca = parseColor(a.color);
  const cb = parseColor(b.color);
  if (!ca || !cb) return t < 0.5 ? a.color : b.color;
  return `rgb(${ca.map((c, k) => Math.round(c + (cb[k] - c) * t)).join(',')})`;
}

export type Threshold = { value: number; color?: string; icon?: string };

/** Threshold rows from config, sorted ascending; rows without a numeric value are dropped. */
export function parseThresholds(raw: unknown): Threshold[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((r: unknown) => {
      if (!r || typeof r !== 'object') return [];
      const o = r as Record<string, unknown>;
      const value = num(o.value);
      if (value === null) return [];
      return [
        {
          value,
          color: typeof o.color === 'string' && o.color.trim() ? o.color.trim() : undefined,
          icon: typeof o.icon === 'string' && o.icon.trim() ? o.icon.trim() : undefined,
        },
      ];
    })
    .sort((a, b) => a.value - b.value);
}

/** The highest threshold at or below the value (undefined below the first one or for NaN). */
export function thresholdAt(list: readonly Threshold[], v: number | null): Threshold | undefined {
  if (v === null || !Number.isFinite(v)) return undefined;
  let hit: Threshold | undefined;
  for (const t of list) if (v >= t.value) hit = t;
  return hit;
}
