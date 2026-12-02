// The history and logbook routes, the request check: plain sentences for a 400, nothing else. Pure.
import {
  DEFAULT_SERIES_POINTS,
  MAX_SERIES_ENTITIES,
  MAX_SERIES_POINTS,
  MAX_SERIES_SPAN_MS,
  MIN_SERIES_POINTS,
  SERIES_ENTITY,
  SERIES_KEY,
} from './series.model';
import { MAX_EVENT_ENTITIES, MAX_EVENT_SPAN_MS } from './events.model';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export type SeriesQuery =
  | { ok: true; entities: string[]; from: number; to: number; points: number }
  | { ok: false; error: string };
export type EventsQuery =
  { ok: true; entities: string[]; from: number; to: number } | { ok: false; error: string };

const refuse = (error: string) => ({ ok: false as const, error });

/** A whole number written in digits (what `Date.now()` and `String(ms)` give), else null. */
function whole(raw: string | null): number | null {
  if (raw === null || !/^-?\d{1,16}$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** Ids from `?entities=a.b,c.d`, de-duplicated, each checked against `valid`. */
function idList(
  sp: URLSearchParams,
  valid: RegExp,
  max: number,
  what: string,
): string[] | { error: string } {
  const ids = [...new Set((sp.get('entities') ?? '').split(',').filter(Boolean))];
  if (!ids.length) return { error: 'entities is required' };
  if (ids.length > max) return { error: `at most ${max} entities` };
  if (!ids.every((id) => valid.test(id))) return { error: `invalid ${what}` };
  return ids;
}

/** `from` and `to` (ms): both whole numbers, `to` clamped to now when it lies more than an hour ahead, `to` after `from`, the span within `maxSpan`. */
function window(
  sp: URLSearchParams,
  now: number,
  maxSpan: number,
): { from: number; to: number } | { error: string } {
  const from = whole(sp.get('from'));
  const asked = whole(sp.get('to'));
  if (from === null || asked === null) return { error: 'from and to must be whole milliseconds' };
  const to = asked > now + HOUR_MS ? now : asked;
  if (to <= from) return { error: 'to must be after from' };
  if (to - from > maxSpan)
    return { error: `the window may be at most ${Math.round(maxSpan / DAY_MS)} days` };
  return { from, to };
}

/** GET /api/ha/series: `entities` (1..40 ids or `entity|attribute` keys), `from`, `to`, `points` (20..720, default 240). `now` is for tests. */
export function parseSeriesQuery(sp: URLSearchParams, now = Date.now()): SeriesQuery {
  const ids = idList(sp, SERIES_KEY, MAX_SERIES_ENTITIES, 'entity key');
  if (!Array.isArray(ids)) return refuse(ids.error);
  const w = window(sp, now, MAX_SERIES_SPAN_MS);
  if ('error' in w) return refuse(w.error);
  const rawPoints = sp.get('points');
  const points = rawPoints === null ? DEFAULT_SERIES_POINTS : whole(rawPoints);
  if (points === null || points < MIN_SERIES_POINTS || points > MAX_SERIES_POINTS)
    return refuse(
      `points must be a whole number from ${MIN_SERIES_POINTS} to ${MAX_SERIES_POINTS}`,
    );
  return { ok: true, entities: ids, ...w, points };
}

/** GET /api/ha/logbook: `entities` (1..40 entity ids), `from`, `to`. `now` is for tests. */
export function parseEventsQuery(sp: URLSearchParams, now = Date.now()): EventsQuery {
  const ids = idList(sp, SERIES_ENTITY, MAX_EVENT_ENTITIES, 'entity id');
  if (!Array.isArray(ids)) return refuse(ids.error);
  const w = window(sp, now, MAX_EVENT_SPAN_MS);
  if ('error' in w) return refuse(w.error);
  return { ok: true, entities: ids, ...w };
}
