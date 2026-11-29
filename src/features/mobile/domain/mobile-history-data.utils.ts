// History for the mobile charts (docs/mobile.md, "Charts"): the ranges a card offers, Home Assistant's history shaped into drawable series, a small cache that
// shares one request between cards and never asks for the same data more than once a minute, and the sentence a screen reader gets. Pure and injectable
// (the loader and the clock are arguments), so test/features/mobile/domain/mobile-history-data.utils.test.ts runs it without a network.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { minMaxAvg, trendOf } from './charts.utils';
import { shortNumber, withUnit } from './mobile-view.utils';
import { HOUR, isNumeric, numericSteps, type Series } from '@/features/live/domain/stats.utils';

export type RangeId = '1h' | '6h' | '24h' | '7d' | '30d';

/** `hours` is what /api/ha/history is asked for; `refreshMs` is how often a visible card looks again (never under a minute: history of an hour ago does not change by the second). */
export const RANGES: Record<
  RangeId,
  { hours: number; label: string; short: string; refreshMs: number }
> = {
  '1h': { hours: 1, label: 'hour', short: '1h', refreshMs: 60_000 },
  '6h': { hours: 6, label: '6 hours', short: '6h', refreshMs: 120_000 },
  '24h': { hours: 24, label: 'day', short: '24h', refreshMs: 300_000 },
  '7d': { hours: 168, label: 'week', short: '7d', refreshMs: 900_000 },
  '30d': { hours: 720, label: 'month', short: '30d', refreshMs: 1_800_000 },
};
export const RANGE_IDS = Object.keys(RANGES) as RangeId[];
export const isRange = (v: unknown): v is RangeId =>
  typeof v === 'string' && Object.hasOwn(RANGES, v);
export const MIN_REFRESH_MS = 60_000;
/** Points asked of the server per series; the chart then draws at most MAX_DRAW_POINTS of them. */
export const HISTORY_POINTS = 160;

// ---- shaping ---------------------------------------------------------------------------------------------------------------

/** One drawable line: parallel times and values. `binary` = an on/off thing drawn as 1/0 steps. */
export type ChartSeries = { id: string; t: number[]; v: number[]; binary: boolean };
export type History = {
  from: number;
  to: number;
  series: ChartSeries[];
  /** asked for but with nothing drawable (text states, no data) */ missing: string[];
};

const ON: Record<string, true> = {
  on: true,
  open: true,
  opening: true,
  home: true,
  true: true,
  playing: true,
  detected: true,
  active: true,
  heating: true,
  cooling: true,
  charging: true,
  unlocked: true,
};
const OFF: Record<string, true> = {
  off: true,
  closed: true,
  closing: true,
  not_home: true,
  away: true,
  false: true,
  idle: true,
  paused: true,
  clear: true,
  inactive: true,
  standby: true,
  locked: true,
};
const GAP: Record<string, true> = { unavailable: true, unknown: true, '': true };
const has = (r: Record<string, true>, k: string) => Object.hasOwn(r, k); // a state called "constructor" is not on

/** A series Home Assistant gave as states: numbers kept as numbers, on/off words as 1/0; anything else (a mode, a track name) cannot be charted: null. */
export function shapeSeries(id: string, s: Series, to: number): ChartSeries | null {
  if (s.kind === 'num') return s.v.length ? { id, t: s.t, v: s.v, binary: false } : null;
  const known = s.changes.filter((c) => !has(GAP, c.s));
  if (!known.length) return null;
  if (known.every((c) => isNumeric(c.s))) {
    const steps = numericSteps(known, to);
    return { id, t: steps.map((p) => p.t), v: steps.map((p) => p.v), binary: false };
  }
  if (!known.every((c) => has(ON, c.s) || has(OFF, c.s))) return null;
  const t = known.map((c) => c.t);
  const v = known.map((c) => (has(ON, c.s) ? 1 : 0));
  if (t[t.length - 1] < to) {
    t.push(to);
    v.push(v[v.length - 1]);
  }
  return { id, t, v, binary: true };
}

/** A thermostat's state is its mode ("heat"); what is charted is the room temperature it measures, an attribute: the server returns it as the series `climate.x|current_temperature`. */
export const CLIMATE_ATTR = 'current_temperature';
const isClimate = (id: string) => id.startsWith('climate.');
export const seriesKey = (id: string): string => (isClimate(id) ? `${id}|${CLIMATE_ATTR}` : id);
/** The attributes to ask the history route for. */
export const attrsFor = (ids: readonly string[]): string[] =>
  ids.some(isClimate) ? [CLIMATE_ATTR] : [];

/** The server's answer for `ids`, in the order asked; entities with nothing drawable are listed in `missing`. */
export function shapeHistory(
  ids: readonly string[],
  res: { from: number; to: number; series: Record<string, Series> },
): History {
  const series: ChartSeries[] = [];
  const missing: string[] = [];
  for (const id of ids) {
    const raw = res.series[seriesKey(id)];
    const shaped = raw ? shapeSeries(id, raw, res.to) : null;
    if (shaped) series.push(shaped);
    else missing.push(id);
  }
  return { from: res.from, to: res.to, series, missing };
}

/** Home Assistant keeps history only so long (10 days by default): when the data starts well after the range does, the chart says so. Null when it fills the range. */
export function historyStart(h: History): number | null {
  const first = Math.min(...h.series.map((s) => s.t[0]));
  return Number.isFinite(first) && first - h.from > (h.to - h.from) * 0.25 ? first : null;
}

/** The unit a reading is shown in ("" when it has none); a thermostat's temperature carries the degree sign. */
export const unitOf = (st?: Pick<HAState, 'entity_id' | 'attributes'>): string =>
  st?.attributes.unit_of_measurement ?? (st?.entity_id.startsWith('climate.') ? '°' : '');

// ---- cache -----------------------------------------------------------------------------------------------------------------

export type HistoryLoader = (
  ids: string[],
  range: RangeId,
  signal: AbortSignal,
) => Promise<History>;
type Flight = { promise: Promise<History>; ctl: AbortController; waiters: number };
type Entry = { at: number; value?: History; flight?: Flight };
const MAX_ENTRIES = 40;

const abortError = () => new DOMException('Aborted', 'AbortError');

/**
 * Shares history between cards. A fresh answer (under `ttl`) is returned as it is; a request already on its way is joined, not repeated; when the last card
 * waiting for a request goes away (the tab changed, the card was removed) the request is cancelled. Failures are not remembered.
 */
export function createHistoryCache(
  load: HistoryLoader,
  now: () => number = Date.now,
  ttl = MIN_REFRESH_MS,
) {
  const entries = new Map<string, Entry>();
  const keyOf = (ids: readonly string[], range: RangeId) => `${[...ids].sort().join(',')}|${range}`;

  function trim() {
    for (const [k, e] of entries) {
      if (entries.size <= MAX_ENTRIES) return;
      if (!e.flight) entries.delete(k);
    }
  }

  function start(key: string, ids: string[], range: RangeId, entry: Entry): Flight {
    const ctl = new AbortController();
    const promise = load(ids, range, ctl.signal).then(
      (value) => {
        entries.set(key, { at: now(), value });
        trim();
        return value;
      },
      (e: unknown) => {
        // a cancelled request was already cleared away by `leave`: a card that came back since owns the entry now
        if (!ctl.signal.aborted) {
          if (entry.value) entries.set(key, { at: entry.at, value: entry.value });
          else entries.delete(key);
        }
        throw e;
      },
    );
    return { promise, ctl, waiters: 0 };
  }

  return {
    /** What is in the cache for this request, however old (to draw while a new answer loads). */
    peek: (ids: readonly string[], range: RangeId): History | undefined =>
      entries.get(keyOf(ids, range))?.value,

    get(
      ids: string[],
      range: RangeId,
      opts: { signal?: AbortSignal; force?: boolean } = {},
    ): Promise<History> {
      const key = keyOf(ids, range);
      const entry = entries.get(key) ?? { at: 0 };
      if (entry.value && !opts.force && now() - entry.at < ttl) return Promise.resolve(entry.value);
      const flight = entry.flight ?? start(key, ids, range, entry);
      if (!entry.flight) {
        entry.flight = flight;
        entries.set(key, entry);
      }
      flight.waiters++;
      const { signal } = opts;
      return new Promise<History>((resolve, reject) => {
        const leave = () => {
          if (--flight.waiters === 0) {
            // cancel it AND forget it now: the next card to ask (a tab that was just switched back to) must start a fresh request, not join the dying one and read its AbortError
            flight.ctl.abort();
            if (entry.flight === flight) {
              delete entry.flight;
              if (!entry.value) entries.delete(key);
            }
          }
          reject(abortError());
        };
        if (signal?.aborted) return leave();
        signal?.addEventListener('abort', leave, { once: true });
        flight.promise
          .then(resolve, reject)
          .finally(() => signal?.removeEventListener('abort', leave));
      });
    },
  };
}

// ---- words -----------------------------------------------------------------------------------------------------------------

const MOVE = { up: 'rising', down: 'falling', flat: 'steady' } as const;

/** What a screen reader (and the table fallback) says about one series: the last value, the extremes and the direction. */
export function describeSeries(
  name: string,
  unit: string | undefined,
  s: Pick<ChartSeries, 'v' | 'binary'>,
): string {
  const mma = minMaxAvg(s.v);
  if (!mma) return `${name}: no data.`;
  if (s.binary)
    return `${name}: ${s.v[s.v.length - 1] ? 'on' : 'off'} now, on ${Math.round(mma.avg * 100)}% of the time.`;
  const w = (n: number) => withUnit(shortNumber(n) ?? String(n), unit);
  return `${name}: ${w(s.v[s.v.length - 1])} now, lowest ${w(mma.min)}, highest ${w(mma.max)}, average ${w(mma.avg)}, ${MOVE[trendOf(s.v)]}.`;
}

/** "Temperature: ... Humidity: ..." for the whole chart, with the range in words. */
export const describeChart = (range: RangeId, lines: readonly string[]): string =>
  `Chart of the last ${RANGES[range].label}. ${lines.join(' ')}`;

/** "+1.2" / "-0.4" / "0": a change with its sign (the unit is the caller's). */
export function signed(change: number): string {
  const s = shortNumber(Math.abs(change)) ?? '0';
  return change > 0 && s !== '0' ? `+${s}` : change < 0 && s !== '0' ? `-${s}` : '0';
}

/** The value `hours` ago from a series (the sample holding then); undefined when the series starts later. */
export function valueHoursAgo(
  s: Pick<ChartSeries, 't' | 'v'>,
  to: number,
  hours: number,
): number | undefined {
  const at = to - hours * HOUR;
  if (!s.t.length || s.t[0] > at + (to - at) * 0.1) return undefined;
  let i = 0;
  while (i + 1 < s.t.length && s.t[i + 1] <= at) i++;
  return s.v[i];
}
