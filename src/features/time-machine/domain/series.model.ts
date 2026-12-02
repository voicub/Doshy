// The history data layer, the wire model: what GET /api/ha/series answers and what every overlay layer reads (docs/time-machine.md).
// Numbers are uniform time buckets (a step function averaged per bucket, so a sensor that reports once an hour still has a value in every bucket it held);
// words (on, off, open, heat...) are the changes themselves. Pure: no fetch, no React.
import { isRecord } from '@/core/utils/guards.utils';

/** The entity id every route and every series key uses. */
export const SERIES_ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
/** A series key: an entity id, or `entity|attribute` for one attribute's changes as a state series (`climate.living|hvac_action`). */
export const SERIES_KEY = /^[a-z0-9_]+\.[a-z0-9_]+(\|[a-z0-9_]+)?$/;
export const MAX_SERIES_ENTITIES = 40;
export const MIN_SERIES_POINTS = 20;
export const MAX_SERIES_POINTS = 720;
export const DEFAULT_SERIES_POINTS = 240;
/** The widest window one request may ask for: about 13 months, the longest Home Assistant statistics are useful for here. */
export const MAX_SERIES_SPAN_MS = 400 * 24 * 3_600_000;
/** Changes kept per state series. */
export const MAX_STATE_CHANGES = 1500;

/** Where a numeric series came from: Home Assistant's recorder (every change), its long-term statistics (hourly or daily mean, min, max), or both (statistics for the part the recorder no longer keeps). */
export type SeriesSource = 'history' | 'statistics' | 'mixed';

export type NumericSeries = {
  kind: 'numeric';
  unit?: string;
  source: SeriesSource;
  /** Width of one bucket (ms). With `source` this is the resolution the owner is told about. */
  stepMs: number;
  /** Bucket centres, oldest first; a bucket with no data is left out (see `gaps`). */
  t: number[];
  /** Time weighted mean per bucket. */
  v: number[];
  /** Lowest and highest reading inside each bucket. */
  lo: number[];
  hi: number[];
  /** Stretches of [from, to] with no data: unavailable, unknown, before the first record or older than what Home Assistant keeps. */
  gaps: [number, number][];
};

export type StateSeries = {
  kind: 'state';
  /** Changes, oldest first: `s[i]` from `t[i]` until `t[i + 1]` (the last one until the end). The state at the window start is the first entry. */
  t: number[];
  s: string[];
  source: 'history';
};

export type EntitySeries = NumericSeries | StateSeries;

export type SeriesBundle = {
  from: number;
  to: number;
  series: Record<string, EntitySeries>;
};

export type SeriesRequest = {
  entities: readonly string[];
  from: number;
  to: number;
  /** Buckets per numeric series (20..720). */
  points?: number;
};

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numbers = (v: unknown, max: number): number[] | null =>
  Array.isArray(v) && v.length <= max && v.every(finite) ? (v as number[]) : null;

function parseNumeric(raw: Record<string, unknown>): NumericSeries | null {
  const t = numbers(raw.t, MAX_SERIES_POINTS);
  const v = numbers(raw.v, MAX_SERIES_POINTS);
  const lo = numbers(raw.lo, MAX_SERIES_POINTS);
  const hi = numbers(raw.hi, MAX_SERIES_POINTS);
  if (
    !t ||
    !v ||
    !lo ||
    !hi ||
    v.length !== t.length ||
    lo.length !== t.length ||
    hi.length !== t.length
  )
    return null;
  if (!finite(raw.stepMs) || raw.stepMs < 1) return null;
  const source: SeriesSource =
    raw.source === 'statistics' || raw.source === 'mixed' ? raw.source : 'history';
  const gaps: [number, number][] = [];
  if (Array.isArray(raw.gaps))
    for (const g of raw.gaps.slice(0, 200) as unknown[])
      if (Array.isArray(g) && finite(g[0]) && finite(g[1]) && g[1] > g[0]) gaps.push([g[0], g[1]]);
  return {
    kind: 'numeric',
    unit: typeof raw.unit === 'string' && raw.unit.length <= 24 ? raw.unit : undefined,
    source,
    stepMs: raw.stepMs,
    t,
    v,
    lo,
    hi,
    gaps,
  };
}

function parseState(raw: Record<string, unknown>): StateSeries | null {
  const t = numbers(raw.t, MAX_STATE_CHANGES);
  if (!t || !Array.isArray(raw.s) || raw.s.length !== t.length) return null;
  if (!raw.s.every((x) => typeof x === 'string' && x.length <= 80)) return null;
  return { kind: 'state', t, s: raw.s as string[], source: 'history' };
}

/** The server's answer, checked: a malformed series is dropped, a malformed whole throws. */
export function parseSeriesBundle(raw: unknown): SeriesBundle {
  if (!isRecord(raw) || !isRecord(raw.series) || !finite(raw.from) || !finite(raw.to))
    throw new Error('The history answer was not in the expected shape');
  const series: Record<string, EntitySeries> = {};
  let n = 0;
  for (const [id, one] of Object.entries(raw.series)) {
    if (!SERIES_KEY.test(id) || !isRecord(one)) continue;
    if (++n > MAX_SERIES_ENTITIES) break;
    const s =
      one.kind === 'numeric' ? parseNumeric(one) : one.kind === 'state' ? parseState(one) : null;
    if (s) series[id] = s;
  }
  return { from: raw.from, to: raw.to, series };
}
