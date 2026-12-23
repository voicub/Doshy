import { parseDateText } from '@/features/lovelace/domain/lovelace-time.utils';
import { isRecord } from '@/core/utils/guards.utils';
import type { SeriesPoint } from '@/features/lovelace/domain/lovelace-hass.model';

// Time series for the chart and energy cards: reading Home Assistant's history and statistics answers, gaps, downsampling, buckets, periods and the previous period. Pure and
// defensive: unavailable and unknown readings are dropped, a malformed answer gives an empty series, big series are capped so a phone or a Raspberry Pi stays smooth.

export type Segment = { start: number; end: number; state: string };

/** The most points a chart ever draws per series, whatever the width (see `drawBudget`). */
export const MAX_POINTS = 600;
/** A card never asks for more raw points than this from one entity; the rest is bucketed by Home Assistant (statistics) or by `bucketize`. */
export const HARD_CAP = 20000;

const BAD = new Set(['unavailable', 'unknown', 'none', '', 'null']);
const toMs = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v))
    return v < 1e11 ? Math.round(v * 1000) : Math.round(v); // seconds or milliseconds
  if (typeof v === 'string') {
    const t = parseDateText(v);
    if (Number.isFinite(t)) return t;
    const n = Number(v);
    return Number.isFinite(n) ? toMs(n) : null;
  }
  return null;
};

type HistoryRow = {
  s?: unknown;
  state?: unknown;
  lu?: unknown;
  lc?: unknown;
  last_updated?: unknown;
  last_changed?: unknown;
  a?: unknown;
  attributes?: unknown;
};

const rowTime = (r: HistoryRow): number | null =>
  toMs(r.lu ?? r.last_updated ?? r.lc ?? r.last_changed);
const rowState = (r: HistoryRow): string => String(r.s ?? r.state ?? '');
const rowAttr = (r: HistoryRow, attr: string): unknown => {
  const a = r.a ?? r.attributes;
  return isRecord(a) ? a[attr] : undefined;
};

/** The rows of an answer of `history/history_during_period` (keyed by entity id) for one entity. */
export const historyRows = (answer: unknown, id: string): HistoryRow[] => {
  const rows = isRecord(answer) ? answer[id] : undefined;
  return Array.isArray(rows) ? (rows as HistoryRow[]) : [];
};

/** Numeric points of one entity's history rows (`attribute`: read that attribute instead of the state). Rows come time ordered from Home Assistant; they are sorted anyway. */
export function numericPoints(rows: readonly HistoryRow[], attribute?: string): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  let lastAttr: unknown;
  for (const r of rows) {
    const t = rowTime(r);
    if (t === null) continue;
    const a = attribute ? rowAttr(r, attribute) : undefined;
    if (attribute && a !== undefined) lastAttr = a; // minimal answers carry attributes on the first row only
    const raw = attribute ? (a ?? lastAttr) : rowState(r);
    if (
      raw === undefined ||
      raw === null ||
      typeof raw === 'boolean' ||
      BAD.has(String(raw).toLowerCase())
    )
      continue;
    const v = Number(String(raw).replace(',', '.'));
    if (Number.isFinite(v)) out.push({ t, v });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** State segments (for timelines): each state lasts until the next row, the last one until `end`. `unavailable` and `unknown` are kept (a swimlane shows them). */
export function stateSegments(rows: readonly HistoryRow[], start: number, end: number): Segment[] {
  const pts = rows
    .flatMap((r) => {
      const t = rowTime(r);
      return t === null ? [] : [{ t: Math.max(t, start), s: rowState(r) }];
    })
    .sort((a, b) => a.t - b.t);
  const out: Segment[] = [];
  pts.forEach((p, i) => {
    const to = Math.min(end, pts[i + 1]?.t ?? end);
    if (to <= p.t) return;
    const prev = out[out.length - 1];
    if (prev && prev.state === p.s && prev.end === p.t) prev.end = to;
    else out.push({ start: p.t, end: to, state: p.s });
  });
  return out;
}

export type StatField = 'mean' | 'min' | 'max' | 'sum' | 'state' | 'change';
type StatRow = { start?: unknown; end?: unknown } & Partial<Record<StatField, unknown>>;

/** Points of a `recorder/statistics_during_period` answer for one statistic id (at the start of each period). `null` values are dropped. */
export function statPoints(answer: unknown, id: string, field: StatField): SeriesPoint[] {
  const rows = isRecord(answer) ? answer[id] : undefined;
  if (!Array.isArray(rows)) return [];
  const out: SeriesPoint[] = [];
  for (const r of rows as StatRow[]) {
    const t = toMs(r.start);
    const v = r[field];
    if (t === null || typeof v !== 'number' || !Number.isFinite(v)) continue;
    out.push({ t, v });
  }
  return out.sort((a, b) => a.t - b.t);
}

// ---- gaps, bounds ---------------------------------------------------------------------------------------------------------------

/** The median distance between neighbouring points, ms (0 for fewer than 2 points). */
export function medianStep(pts: readonly SeriesPoint[]): number {
  if (pts.length < 2) return 0;
  const d = pts
    .slice(1)
    .map((p, i) => p.t - pts[i].t)
    .sort((a, b) => a - b);
  return d[Math.floor(d.length / 2)];
}

/** Line pieces: a new piece starts where the gap to the previous point is bigger than `maxGapMs` (default: ten times the median step, at least 15 minutes). */
export function splitGaps(pts: readonly SeriesPoint[], maxGapMs?: number): SeriesPoint[][] {
  const limit = maxGapMs ?? Math.max(15 * 60_000, medianStep(pts) * 10);
  const out: SeriesPoint[][] = [];
  let cur: SeriesPoint[] = [];
  for (const p of pts) {
    if (cur.length && p.t - cur[cur.length - 1].t > limit) {
      out.push(cur);
      cur = [];
    }
    cur.push(p);
  }
  if (cur.length) out.push(cur);
  return out;
}

export type Bounds = {
  min: number;
  max: number;
  mean: number;
  first: number;
  last: number;
  sum: number;
  count: number;
};
export function boundsOf(pts: readonly SeriesPoint[]): Bounds | null {
  if (!pts.length) return null;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const p of pts) {
    if (p.v < min) min = p.v;
    if (p.v > max) max = p.v;
    sum += p.v;
  }
  return {
    min,
    max,
    mean: sum / pts.length,
    first: pts[0].v,
    last: pts[pts.length - 1].v,
    sum,
    count: pts.length,
  };
}

// ---- downsampling -----------------------------------------------------------------------------------------------------------------

/** Largest Triangle Three Buckets: `n` points that keep the shape of the line. */
export function lttb(pts: readonly SeriesPoint[], n: number): SeriesPoint[] {
  if (n >= pts.length || n < 3) return pts.slice();
  const out: SeriesPoint[] = [pts[0]];
  const every = (pts.length - 2) / (n - 2);
  let a = 0;
  for (let i = 0; i < n - 2; i++) {
    const nextStart = Math.floor((i + 1) * every) + 1;
    const nextEnd = Math.min(Math.floor((i + 2) * every) + 1, pts.length);
    let avgT = 0;
    let avgV = 0;
    for (let j = nextStart; j < nextEnd; j++) {
      avgT += pts[j].t;
      avgV += pts[j].v;
    }
    const cnt = Math.max(1, nextEnd - nextStart);
    avgT /= cnt;
    avgV /= cnt;
    const from = Math.floor(i * every) + 1;
    const to = Math.floor((i + 1) * every) + 1;
    let best = -1;
    let pick = from;
    for (let j = from; j < to; j++) {
      const area = Math.abs(
        (pts[a].t - avgT) * (pts[j].v - pts[a].v) - (pts[a].t - pts[j].t) * (avgV - pts[a].v),
      );
      if (area > best) {
        best = area;
        pick = j;
      }
    }
    out.push(pts[pick]);
    a = pick;
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** About `n` points as the lowest and highest value of each bucket (spikes survive; for power and counters). Time ordered. */
export function minMaxBuckets(pts: readonly SeriesPoint[], n: number): SeriesPoint[] {
  if (n >= pts.length || n < 4) return pts.slice();
  const per = Math.ceil(pts.length / Math.floor(n / 2));
  const out: SeriesPoint[] = [];
  for (let i = 0; i < pts.length; i += per) {
    const chunk = pts.slice(i, i + per);
    const lo = chunk.reduce((m, p) => (p.v < m.v ? p : m));
    const hi = chunk.reduce((m, p) => (p.v > m.v ? p : m));
    out.push(
      ...(lo.t <= hi.t ? [lo, hi] : [hi, lo]).filter((p, j, arr) => j === 0 || p !== arr[0]),
    );
  }
  return out;
}

/** Points to draw for a chart `widthPx` wide: about one per two pixels, never more than MAX_POINTS. */
export const drawBudget = (widthPx: number): number =>
  Math.max(24, Math.min(MAX_POINTS, Math.round(widthPx / 2)));

export const downsample = (
  pts: readonly SeriesPoint[],
  widthPx: number,
  mode: 'lttb' | 'minmax' = 'lttb',
): SeriesPoint[] =>
  mode === 'minmax' ? minMaxBuckets(pts, drawBudget(widthPx)) : lttb(pts, drawBudget(widthPx));

// ---- buckets and periods ----------------------------------------------------------------------------------------------------

export type Aggregate = 'mean' | 'sum' | 'min' | 'max' | 'first' | 'last' | 'count' | 'delta';
export type Bucket = { t: number; end: number; v: number | null };

function reduceChunk(chunk: readonly SeriesPoint[], agg: Aggregate): number | null {
  if (!chunk.length) return null;
  switch (agg) {
    case 'sum':
      return chunk.reduce((s, p) => s + p.v, 0);
    case 'min':
      return Math.min(...chunk.map((p) => p.v));
    case 'max':
      return Math.max(...chunk.map((p) => p.v));
    case 'first':
      return chunk[0].v;
    case 'last':
      return chunk[chunk.length - 1].v;
    case 'count':
      return chunk.length;
    case 'delta':
      return chunk[chunk.length - 1].v - chunk[0].v;
    default:
      return chunk.reduce((s, p) => s + p.v, 0) / chunk.length;
  }
}

/** Equal buckets of `bucketMs` from `from` to `to`, each holding the aggregate of the points inside it (null when empty). At most 2000 buckets. */
export function bucketize(
  pts: readonly SeriesPoint[],
  from: number,
  to: number,
  bucketMs: number,
  agg: Aggregate,
): Bucket[] {
  if (!(to > from) || !(bucketMs > 0)) return [];
  const n = Math.min(2000, Math.ceil((to - from) / bucketMs));
  const chunks: SeriesPoint[][] = Array.from({ length: n }, () => []);
  for (const p of pts) {
    const i = Math.floor((p.t - from) / bucketMs);
    if (i >= 0 && i < n) chunks[i].push(p);
  }
  return chunks.map((c, i) => ({
    t: from + i * bucketMs,
    end: Math.min(to, from + (i + 1) * bucketMs),
    v: reduceChunk(c, agg),
  }));
}

/** A cumulative counter (total energy) as consumption per bucket: the rise inside each bucket, negative steps (a meter reset) counting as zero. */
export function counterDeltas(
  pts: readonly SeriesPoint[],
  from: number,
  to: number,
  bucketMs: number,
): Bucket[] {
  const out = bucketize(pts, from, to, bucketMs, 'last');
  let prev: number | null = pts.find((p) => p.t < from)?.v ?? pts[0]?.v ?? null;
  return out.map((b) => {
    if (b.v === null) return { ...b, v: null };
    const d = prev === null ? 0 : Math.max(0, b.v - prev);
    prev = b.v;
    return { ...b, v: d };
  });
}

export const PERIODS = ['hour', 'day', 'week', 'month', 'year'] as const;
export type Period = (typeof PERIODS)[number];
export type PeriodRange = {
  from: number;
  to: number;
  bucketMs: number;
  statPeriod: '5minute' | 'hour' | 'day' | 'week' | 'month';
  label: string;
};

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

/**
 * The window of a period, `offset` periods back (0 = now). `hour`/`day` are rolling windows ending now (offset 0); `week`, `month`, `year` are rolling too (last 7 days, 30 days,
 * 365 days) so a chart is never nearly empty on a Monday. Buckets suit a chart: 5 min, 30 min, 1 h (week), 1 day (month), 1 week (year).
 */
export function periodRange(period: Period, now: number, offset = 0): PeriodRange {
  const spec: Record<
    Period,
    { len: number; bucket: number; stat: PeriodRange['statPeriod']; label: string }
  > = {
    hour: { len: HOUR, bucket: 5 * MIN, stat: '5minute', label: 'Last hour' },
    day: { len: DAY, bucket: 30 * MIN, stat: 'hour', label: 'Last 24 hours' },
    week: { len: 7 * DAY, bucket: HOUR * 6, stat: 'hour', label: 'Last 7 days' },
    month: { len: 30 * DAY, bucket: DAY, stat: 'day', label: 'Last 30 days' },
    year: { len: 365 * DAY, bucket: 7 * DAY, stat: 'week', label: 'Last 365 days' },
  };
  const s = spec[period];
  const to = now - offset * s.len;
  return {
    from: to - s.len,
    to,
    bucketMs: s.bucket,
    statPeriod: s.stat,
    label: offset ? `${s.label} (previous)` : s.label,
  };
}

/** The same points moved forward by `deltaMs` (the previous period drawn over the current one). */
export const shiftPoints = (pts: readonly SeriesPoint[], deltaMs: number): SeriesPoint[] =>
  pts.map((p) => ({ t: p.t + deltaMs, v: p.v }));

/** Value at time `t` by linear interpolation between neighbours, or null outside the series. Points are time ordered. */
export function valueAt(pts: readonly SeriesPoint[], t: number): number | null {
  if (!pts.length || t < pts[0].t || t > pts[pts.length - 1].t) return null;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  return b.t === a.t ? a.v : a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
}

/** Index of the point nearest in time to `t` (-1 for an empty series). */
export function nearestIndex(pts: readonly SeriesPoint[], t: number): number {
  if (!pts.length) return -1;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].t <= t) lo = mid;
    else hi = mid;
  }
  return Math.abs(pts[lo].t - t) <= Math.abs(pts[hi].t - t) ? lo : hi;
}

/** Cache key of a request: the same entities, window and kind are the same answer. Windows are rounded to `roundMs` so the key is stable between refreshes. */
export const requestKey = (
  kind: string,
  ids: readonly string[],
  from: number,
  to: number,
  roundMs = 60_000,
): string =>
  `${kind}|${[...ids].sort().join(',')}|${Math.floor(from / roundMs)}|${Math.floor(to / roundMs)}`;
