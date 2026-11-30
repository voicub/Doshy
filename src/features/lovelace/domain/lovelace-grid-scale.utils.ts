// Colour scales of the heatmap: a value to a colour. Sequential (low to high), diverging (two colours around a midpoint, neutral in the middle) and threshold steps (a list of
// from + colour). Optional discrete levels and a curve for skewed data. Colours are CSS strings: two colours that can be read (#hex, rgb()) are mixed exactly, anything else
// (a theme variable, `color-mix(...)`) is mixed by the browser with `color-mix`. Pure.

export const SCALE_KINDS = ['sequential', 'diverging', 'steps'] as const;
export type ScaleKind = (typeof SCALE_KINDS)[number];
export const CURVES = ['linear', 'sqrt', 'log'] as const;
export type Curve = (typeof CURVES)[number];

export type ScaleStep = { from: number; color: string; label?: string };

export type ColorScale = {
  kind: ScaleKind;
  min: number;
  max: number;
  /** diverging: the value that gets the neutral colour */ mid: number;
  low: string;
  high: string;
  neutral: string;
  steps: readonly ScaleStep[];
  /** 0: smooth; 2 or more: that many flat colours (per side for diverging) */ levels: number;
  curve: Curve;
};

export type Rgba = readonly [number, number, number, number];

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC =
  /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i;
const channel = (s: string): number =>
  s.endsWith('%') ? (parseFloat(s) / 100) * 255 : parseFloat(s);
const unit = (s: string): number => (s.endsWith('%') ? parseFloat(s) / 100 : parseFloat(s));
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const byte = (v: number): number => Math.min(255, Math.max(0, Math.round(v)));

/** A `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` or `rgba()` colour as numbers, or null for anything else (a variable, a name, color-mix). */
export function parseColor(raw: string): Rgba | null {
  const s = raw.trim();
  const h = HEX.exec(s);
  if (h) {
    const x = h[1].length <= 4 ? [...h[1]].map((c) => c + c).join('') : h[1];
    const a = x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1;
    return [
      parseInt(x.slice(0, 2), 16),
      parseInt(x.slice(2, 4), 16),
      parseInt(x.slice(4, 6), 16),
      a,
    ];
  }
  const f = FUNC.exec(s);
  if (!f) return null;
  const rgb = [channel(f[1]), channel(f[2]), channel(f[3])];
  const a = f[4] === undefined ? 1 : unit(f[4]);
  if (![...rgb, a].every(Number.isFinite)) return null;
  return [byte(rgb[0]), byte(rgb[1]), byte(rgb[2]), clamp01(a)];
}

const rgbaText = (c: Rgba): string =>
  `rgba(${byte(c[0])}, ${byte(c[1])}, ${byte(c[2])}, ${+clamp01(c[3]).toFixed(3)})`;

/** `a` moved `t` (0..1) of the way to `b`. Readable colours mix to an `rgba()` (alpha mixed too); others to `color-mix` for the browser to resolve. */
export function mixColors(a: string, b: string, t: number): string {
  const k = clamp01(Number.isFinite(t) ? t : 0);
  if (k === 0) return a;
  if (k === 1) return b;
  const ca = parseColor(a);
  const cb = parseColor(b);
  if (ca && cb)
    return rgbaText([
      ca[0] + (cb[0] - ca[0]) * k,
      ca[1] + (cb[1] - ca[1]) * k,
      ca[2] + (cb[2] - ca[2]) * k,
      ca[3] + (cb[3] - ca[3]) * k,
    ]);
  return `color-mix(in srgb, ${b} ${Math.round(k * 100)}%, ${a})`;
}

/** The colour at `alpha` (0..1) of its strength. */
export function fade(color: string, alpha: number): string {
  const c = parseColor(color);
  const k = clamp01(alpha);
  return c
    ? rgbaText([c[0], c[1], c[2], c[3] * k])
    : `color-mix(in srgb, ${color} ${Math.round(k * 100)}%, transparent)`;
}

/** The curve applied to a 0..1 fraction (both ends stay where they are). */
export function curved(t: number, curve: Curve): number {
  const k = clamp01(t);
  if (curve === 'sqrt') return Math.sqrt(k);
  if (curve === 'log') return Math.log1p(k * 9) / Math.log(10);
  return k;
}

/** A fraction snapped to `levels` flat steps (0 or 1 level: not snapped). The top fraction stays 1 and the bottom 0, so the first and last colours are always used. */
export function quantize(t: number, levels: number): number {
  const n = Math.floor(levels);
  if (n < 2) return t;
  return Math.min(n - 1, Math.floor(clamp01(t) * n)) / (n - 1);
}

export type ScaleInput = {
  kind: ScaleKind;
  /** fixed ends; empty: the data's */ min?: number;
  max?: number;
  mid?: number;
  low: string;
  high: string;
  neutral: string;
  steps?: readonly ScaleStep[];
  levels?: number;
  curve?: Curve;
};

const finite = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** The scale for a card's settings and the range of its data (`dataMin`/`dataMax`: null when there is none). The midpoint defaults to 0 when the range crosses 0, else the middle. */
export function buildScale(
  i: ScaleInput,
  dataMin: number | null,
  dataMax: number | null,
): ColorScale {
  const steps = [...(i.steps ?? [])].filter((s) => finite(s.from)).sort((a, b) => a.from - b.from);
  let min = finite(i.min) ? i.min : (dataMin ?? 0);
  let max = finite(i.max) ? i.max : (dataMax ?? 1);
  if (min > max) [min, max] = [max, min];
  const crosses = min < 0 && max > 0;
  const mid = finite(i.mid) ? Math.min(max, Math.max(min, i.mid)) : crosses ? 0 : (min + max) / 2;
  return {
    kind: i.kind,
    min,
    max,
    mid,
    low: i.low,
    high: i.high,
    neutral: i.neutral,
    steps,
    levels: Math.max(0, Math.floor(i.levels ?? 0)),
    curve: i.curve ?? 'linear',
  };
}

/** 0..1: how far along the scale a value is (diverging: 0 at the midpoint, 1 at either end). */
export function fraction(s: ColorScale, v: number): number {
  if (s.kind === 'steps') {
    if (!s.steps.length) return 0;
    const at = s.steps.findLastIndex((x) => x.from <= v);
    return at < 0 || s.steps.length === 1 ? (at < 0 ? 0 : 1) : at / (s.steps.length - 1);
  }
  if (s.kind === 'diverging') {
    const span = v >= s.mid ? s.max - s.mid : s.mid - s.min;
    const t = span <= 0 ? (v === s.mid ? 0 : 1) : Math.abs(v - s.mid) / span;
    return quantize(curved(t, s.curve), s.levels);
  }
  const span = s.max - s.min;
  const t = span <= 0 ? 1 : (v - s.min) / span;
  return quantize(curved(t, s.curve), s.levels);
}

/** The colour of a value. Out of range values take the colour of the nearest end. */
export function colorAt(s: ColorScale, v: number): string {
  if (s.kind === 'steps') {
    const step = s.steps.findLast((x) => x.from <= v);
    return step ? step.color : s.neutral;
  }
  const t = fraction(s, v);
  if (s.kind === 'diverging') return mixColors(s.neutral, v >= s.mid ? s.high : s.low, t);
  return mixColors(s.low, s.high, t);
}

export type LegendStop = { at: number; color: string };
const LEGEND_SAMPLES = 10;

/** Gradient stops for a smooth legend, sampled through `colorAt` so a curve shows in it (at 0..1 along the legend). */
export function legendStops(s: ColorScale): LegendStop[] {
  return Array.from({ length: LEGEND_SAMPLES + 1 }, (_, i) => {
    const at = i / LEGEND_SAMPLES;
    return { at, color: colorAt(s, s.min + (s.max - s.min) * at) };
  });
}

export type LegendSwatch = { color: string; label: string };

/** Flat swatches for a legend of steps or of discrete levels (`format` writes a number). Smooth scales have none. */
export function legendSwatches(s: ColorScale, format: (v: number) => string): LegendSwatch[] {
  if (s.kind === 'steps')
    return s.steps.map((x) => ({ color: x.color, label: x.label ?? format(x.from) }));
  if (s.levels < 2) return [];
  const sample = (n: number): number[] =>
    Array.from({ length: n }, (_, i) => (n === 1 ? 1 : i / (n - 1)));
  if (s.kind === 'sequential')
    return sample(s.levels).map((t) => ({ color: mixColors(s.low, s.high, t), label: '' }));
  const down = sample(s.levels)
    .reverse()
    .map((t) => ({ color: mixColors(s.neutral, s.low, t), label: '' }));
  const up = sample(s.levels).map((t) => ({ color: mixColors(s.neutral, s.high, t), label: '' }));
  return [...down.slice(0, -1), ...up];
}

/** The legend gradient as a CSS value. */
export const legendGradient = (s: ColorScale): string =>
  `linear-gradient(90deg, ${legendStops(s)
    .map((x) => `${x.color} ${+(x.at * 100).toFixed(1)}%`)
    .join(', ')})`;
