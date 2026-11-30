// The geometry every chart card shares: linear scales, nice axis ticks, time ticks at human boundaries, and SVG paths for lines (straight, stepped, smooth), areas and bands.
// Pure: numbers in, strings out. Cards draw what these return.

export type Pt = { x: number; y: number };

export type Scale = {
  (v: number): number;
  invert(p: number): number;
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
};

/** A linear scale; a zero width domain maps everything to the middle of the range. */
export function linearScale(d0: number, d1: number, r0: number, r1: number): Scale {
  const span = d1 - d0;
  const f = ((v: number) =>
    span === 0 ? (r0 + r1) / 2 : r0 + ((v - d0) / span) * (r1 - r0)) as Scale & {
    domain: [number, number];
    range: [number, number];
  };
  f.invert = (p: number) => (r1 === r0 ? d0 : d0 + ((p - r0) / (r1 - r0)) * span);
  Object.defineProperty(f, 'domain', { value: [d0, d1] });
  Object.defineProperty(f, 'range', { value: [r0, r1] });
  return f;
}

/** 1, 2, 5 times a power of ten: about `count` ticks from `lo` to `hi` (inclusive of the covering multiples). */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (hi < lo) [lo, hi] = [hi, lo];
  if (hi === lo) return [lo];
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step)
    out.push(+v.toFixed(12));
  return out;
}

/** A y domain that covers the data, rounded to the ticks, with room (`pad` of the span) above and below; `zero` forces the baseline to include 0. */
export function niceDomain(
  lo: number,
  hi: number,
  opts: { zero?: boolean; pad?: number; count?: number } = {},
): [number, number] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  let a = opts.zero ? Math.min(0, lo) : lo;
  let b = opts.zero ? Math.max(0, hi) : hi;
  if (a === b) {
    a -= 1;
    b += 1;
  }
  const pad = (b - a) * (opts.pad ?? 0.06);
  const ticks = niceTicks(a - (opts.zero && a === 0 ? 0 : pad), b + pad, opts.count ?? 5);
  if (ticks.length < 2) return [a, b];
  return [Math.min(ticks[0], a), Math.max(ticks[ticks.length - 1], b)];
}

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const STEPS = [
  MIN,
  5 * MIN,
  15 * MIN,
  30 * MIN,
  HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
  2 * DAY,
  7 * DAY,
  14 * DAY,
  30 * DAY,
  90 * DAY,
];

/** Tick times (ms) at round local clock boundaries between `from` and `to`, about `count` of them. */
export function timeTicks(from: number, to: number, count = 5): number[] {
  if (!(to > from)) return [];
  const want = (to - from) / Math.max(1, count);
  const step = STEPS.find((s) => s >= want) ?? STEPS[STEPS.length - 1];
  const offset = new Date(from).getTimezoneOffset() * MIN; // align to local midnight, not UTC
  const out: number[] = [];
  for (let t = Math.ceil((from - offset) / step) * step + offset; t <= to; t += step) out.push(t);
  return out;
}

/** A tick time as short text suiting the whole span: clock times inside two days, dates beyond. */
export function timeLabel(t: number, spanMs: number, locale?: string): string {
  const d = new Date(t);
  try {
    if (spanMs <= 2 * DAY)
      return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false });
    if (spanMs <= 120 * DAY)
      return d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
    return d.toLocaleDateString(locale, { month: 'short', year: '2-digit' });
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

const r = (n: number): string => (Math.round(n * 100) / 100).toString();

export type LineMode = 'line' | 'step' | 'step-before' | 'step-after' | 'spline';

/** Fritsch-Carlson slopes: a monotone cubic through the points never overshoots between them (a power curve stays at or above zero). */
function slopes(p: readonly Pt[]): number[] {
  const n = p.length;
  const d: number[] = [];
  const m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1].y - p[i].y) / (p[i + 1].x - p[i].x || 1));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m;
}

/** The path segments (without the leading M) joining `p` in a mode. */
function segments(p: readonly Pt[], mode: LineMode): string {
  if (mode === 'line' || p.length < 3)
    return p
      .slice(1)
      .map((q) => `L${r(q.x)} ${r(q.y)}`)
      .join('');
  if (mode === 'step' || mode === 'step-after')
    return p
      .slice(1)
      .map((q, i) => `L${r(q.x)} ${r(p[i].y)}L${r(q.x)} ${r(q.y)}`)
      .join('');
  if (mode === 'step-before')
    return p
      .slice(1)
      .map((q, i) => `L${r(p[i].x)} ${r(q.y)}L${r(q.x)} ${r(q.y)}`)
      .join('');
  const m = slopes(p);
  return p
    .slice(1)
    .map((q, i) => {
      const a = p[i];
      const dx = (q.x - a.x) / 3;
      return `C${r(a.x + dx)} ${r(a.y + m[i] * dx)} ${r(q.x - dx)} ${r(q.y - m[i + 1] * dx)} ${r(q.x)} ${r(q.y)}`;
    })
    .join('');
}

/** An SVG path through the points (empty for none; a lone point is a dot-length line so a caps-round stroke shows it). */
export function linePath(p: readonly Pt[], mode: LineMode = 'line'): string {
  if (!p.length) return '';
  if (p.length === 1) return `M${r(p[0].x)} ${r(p[0].y)}h0.01`;
  return `M${r(p[0].x)} ${r(p[0].y)}${segments(p, mode)}`;
}

/** The area between a line and the horizontal `baseline` (y in pixels), closed. */
export function areaPath(p: readonly Pt[], baseline: number, mode: LineMode = 'line'): string {
  if (p.length < 2) return '';
  return `${linePath(p, mode)}L${r(p[p.length - 1].x)} ${r(baseline)}L${r(p[0].x)} ${r(baseline)}Z`;
}

/** The band between an upper and a lower line over the same x values (a min and max range): upper left to right, lower back. */
export function bandPath(
  upper: readonly Pt[],
  lower: readonly Pt[],
  mode: LineMode = 'line',
): string {
  if (upper.length < 2 || upper.length !== lower.length) return '';
  const back = [...lower].reverse();
  return `${linePath(upper, mode)}L${r(back[0].x)} ${r(back[0].y)}${segments(back, mode)}Z`;
}

/** A stack: for each layer the running total below it and with it, per index (missing values count as 0). Layers must share the same length. */
export function stackLayers(
  layers: readonly (readonly (number | null)[])[],
): { y0: number[]; y1: number[] }[] {
  const n = Math.max(0, ...layers.map((l) => l.length));
  const base = new Array<number>(n).fill(0);
  return layers.map((l) => {
    const y0 = base.slice();
    const y1 = base.map((b, i) => b + Math.max(0, l[i] ?? 0));
    for (let i = 0; i < n; i++) base[i] = y1[i];
    return { y0, y1 };
  });
}
