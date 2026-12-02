// The history data layer, the server side shaping: Home Assistant history rows (and long-term statistics spans) into a `SeriesBundle`. Pure (no fetch, no Next).
// Numbers are a step function (a row holds until the next one, the last until `to`) averaged per uniform bucket; words are the changes themselves.
import { isRecord } from '@/core/utils/guards.utils';
import {
  MAX_STATE_CHANGES,
  type EntitySeries,
  type NumericSeries,
  type StateSeries,
} from './series.model';
import { epochMs } from './time-stamp.utils';

export const MAX_GAPS = 200;
const MAX_WORD = 80;

/** A stretch of time with one reading (history: mean = lo = hi) or an hour of long-term statistics (mean, lowest, highest). */
export type Span = { a: number; b: number; mean: number; lo: number; hi: number };
/** One history row: when, the state (or the attribute of an `entity|attr` key) as text. */
export type HistoryRow = { t: number; s: string; attrs: Record<string, unknown> | null };
export type EntityRows = { rows: HistoryRow[]; unit?: string };

export const isBad = (s: string): boolean => s === 'unavailable' || s === 'unknown' || s === '';
const isNumber = (s: string): boolean => !isBad(s) && Number.isFinite(Number(s));

/** Home Assistant's history answers (one list of per-entity row lists per query) as rows per entity id; only `wanted` ids, only rows up to `to`, the clock clamped to `from`. */
export function readHistory(
  answers: readonly unknown[],
  wanted: ReadonlySet<string>,
  from: number,
  to: number,
): Map<string, EntityRows> {
  const out = new Map<string, EntityRows>();
  for (const answer of answers) {
    if (!Array.isArray(answer)) continue;
    for (const list of answer as unknown[]) {
      if (!Array.isArray(list) || !list.length) continue;
      const first: unknown = list[0];
      const id = isRecord(first) && typeof first.entity_id === 'string' ? first.entity_id : '';
      if (!wanted.has(id) || out.has(id)) continue;
      const rows: HistoryRow[] = [];
      let unit: string | undefined;
      for (const row of list as unknown[]) {
        if (!isRecord(row) || typeof row.state !== 'string') continue;
        const stamp = epochMs(row.last_updated ?? row.last_changed); // last_updated also moves on attribute changes
        if (stamp === null || stamp >= to) continue;
        const attrs = isRecord(row.attributes) ? row.attributes : null;
        if (unit === undefined && typeof attrs?.unit_of_measurement === 'string')
          unit = attrs.unit_of_measurement;
        rows.push({ t: Math.max(from, stamp), s: row.state, attrs });
      }
      if (rows.length) out.set(id, { rows, unit });
    }
  }
  return out;
}

/** An attribute as text for a state series ("unknown" when the row does not have it). */
function attrText(v: unknown): string {
  if (v === undefined || v === null) return 'unknown';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

const rowsOf = (key: string, data: EntityRows): { t: number; s: string }[] => {
  const bar = key.indexOf('|');
  if (bar < 0) return data.rows; // the state itself: no copy
  const attr = key.slice(bar + 1);
  return data.rows.map((r) => ({ t: r.t, s: attrText(r.attrs?.[attr]) }));
};

/** Numbers across the window as `points` uniform buckets; spans must be ascending and not overlap. A bucket nobody covers is left out. */
export function bucketSpans(
  spans: readonly Span[],
  from: number,
  to: number,
  points: number,
): Pick<NumericSeries, 'stepMs' | 't' | 'v' | 'lo' | 'hi'> {
  const step = (to - from) / points;
  const w = new Float64Array(points);
  const sum = new Float64Array(points);
  const lo = new Float64Array(points).fill(Infinity);
  const hi = new Float64Array(points).fill(-Infinity);
  for (const s of spans) {
    const a = Math.max(from, s.a);
    const b = Math.min(to, s.b);
    if (b <= a) continue;
    const last = Math.min(points - 1, Math.ceil((b - from) / step) - 1);
    for (let i = Math.max(0, Math.floor((a - from) / step)); i <= last; i++) {
      const cover = Math.min(b, from + (i + 1) * step) - Math.max(a, from + i * step);
      if (cover <= 0) continue;
      w[i] += cover;
      sum[i] += s.mean * cover;
      if (s.lo < lo[i]) lo[i] = s.lo;
      if (s.hi > hi[i]) hi[i] = s.hi;
    }
  }
  const out = {
    stepMs: step,
    t: [] as number[],
    v: [] as number[],
    lo: [] as number[],
    hi: [] as number[],
  };
  for (let i = 0; i < points; i++) {
    if (w[i] <= 0) continue;
    out.t.push(from + (i + 0.5) * step);
    out.v.push(sum[i] / w[i]);
    out.lo.push(lo[i]);
    out.hi.push(hi[i]);
  }
  return out;
}

/** Ascending stretches merged where they touch or overlap. */
function mergeRanges(ranges: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const r of [...ranges].sort((x, y) => x[0] - y[0])) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** The stretches of [from, to] no span covers that are longer than `minLen`. */
function holes(
  spans: readonly Span[],
  from: number,
  to: number,
  minLen: number,
): [number, number][] {
  const out: [number, number][] = [];
  let cursor = from;
  for (const s of spans) {
    if (s.a - cursor > minLen) out.push([cursor, s.a]);
    cursor = Math.max(cursor, s.b);
  }
  if (to - cursor > minLen) out.push([cursor, to]);
  return out;
}

/** History rows as spans (a usable reading holds until the next row) and the stretches the sensor was unavailable or unknown. */
function historySpans(rows: readonly { t: number; s: string }[], to: number) {
  const spans: Span[] = [];
  const bad: [number, number][] = [];
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i].t;
    const b = i + 1 < rows.length ? rows[i + 1].t : to;
    if (b <= a) continue;
    if (isBad(rows[i].s)) bad.push([a, b]);
    else {
      const v = Number(rows[i].s);
      spans.push({ a, b, mean: v, lo: v, hi: v });
    }
  }
  return { spans, bad };
}

/** The recorder's history for one numeric key, plus the statistics spans (hourly or daily) that cover the time before the recorder's first row. */
function numericSeries(
  rows: readonly { t: number; s: string }[],
  stats: readonly Span[],
  unit: string | undefined,
  from: number,
  to: number,
  points: number,
): NumericSeries {
  const { spans: recorded, bad } = historySpans(rows, to);
  const cut = rows.length ? rows[0].t : to; // statistics only count before the recorder knows the entity
  const older = stats.filter((s) => s.a < cut).map((s) => ({ ...s, b: Math.min(s.b, cut) }));
  const spans = [...older, ...recorded];
  const buckets = bucketSpans(spans, from, to, points);
  const lead: [number, number][] = spans.length && spans[0].a > from ? [[from, spans[0].a]] : [];
  const gaps = mergeRanges([...holes(spans, from, to, 2 * buckets.stepMs), ...lead, ...bad]).slice(
    0,
    MAX_GAPS,
  );
  const source = !older.length ? 'history' : recorded.length ? 'mixed' : 'statistics';
  return { kind: 'numeric', ...(unit !== undefined && { unit }), source, ...buckets, gaps };
}

function stateSeries(rows: readonly { t: number; s: string }[]): StateSeries {
  const t: number[] = [];
  const s: string[] = [];
  for (const r of rows) {
    const word = r.s.slice(0, MAX_WORD);
    if (s.length && s[s.length - 1] === word) continue;
    t.push(r.t);
    s.push(word);
  }
  const keep = Math.max(0, t.length - MAX_STATE_CHANGES);
  return { kind: 'state', t: t.slice(keep), s: s.slice(keep), source: 'history' };
}

/**
 * One key's series. Every usable row a number: numeric (history, plus `stats` for the part the recorder no longer keeps); otherwise the changes as words.
 * undefined when there is nothing to show (no history rows and no statistics).
 */
export function shapeSeries(
  key: string,
  data: EntityRows | undefined,
  stats: { spans: readonly Span[]; unit?: string } | undefined,
  from: number,
  to: number,
  points: number,
): EntitySeries | undefined {
  const rows = data ? rowsOf(key, data) : [];
  const numeric = rows.every((r) => isBad(r.s) || isNumber(r.s));
  if (!numeric) return stateSeries(rows);
  if (!rows.length && !stats?.spans.length) return undefined;
  const unit = key.includes('|') ? undefined : (data?.unit ?? stats?.unit);
  return numericSeries(rows, stats?.spans ?? [], unit, from, to, points);
}

/**
 * The Home Assistant history queries: one with attributes for the entities some key asks an attribute of, one minimal for the rest (omitted when empty).
 * `significant_changes_only=0`: a brightness change is not a "significant" change of state, but it is what an attribute series shows.
 */
export function historyPaths(
  entities: readonly string[],
  withAttrs: ReadonlySet<string>,
  from: number,
  to: number,
): string[] {
  const q = `end_time=${encodeURIComponent(new Date(to).toISOString())}&significant_changes_only=0`;
  const path = (ids: string[], flags: string) =>
    `history/period/${new Date(from).toISOString()}?filter_entity_id=${ids.join(',')}${flags}&${q}`; // ids are validated: their commas stay literal
  const rich = entities.filter((id) => withAttrs.has(id));
  const plain = entities.filter((id) => !withAttrs.has(id));
  const out: string[] = [];
  if (rich.length) out.push(path(rich, ''));
  if (plain.length) out.push(path(plain, '&minimal_response&no_attributes'));
  return out;
}
