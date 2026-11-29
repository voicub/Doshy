const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const ATTR = /^[a-z0-9_]+$/;
export const MAX_HISTORY_ENTITIES = 24;
export const MAX_HISTORY_ATTRS = 6;
/** A month, for the mobile Graph card; Home Assistant answers with what its recorder still keeps (10 days by default). */
export const MAX_HISTORY_HOURS = 720;

export type HistoryQuery =
  | { ok: true; entities: string[]; attrs: string[]; hours: number; points: number }
  | { ok: false; error: string };

const intParam = (v: string | null, def: number) =>
  v === null ? def : /^\d+$/.test(v) ? Number(v) : NaN;

/** The request's `entities`, `attrs` (comma separated), `hours` (1..720) and `points` (20..500), checked. The errors are the sentences the route answers 400 with. */
export function parseHistoryQuery(sp: URLSearchParams): HistoryQuery {
  const entities = [...new Set((sp.get('entities') ?? '').split(',').filter(Boolean))];
  const attrs = [...new Set((sp.get('attrs') ?? '').split(',').filter(Boolean))];
  const hours = intParam(sp.get('hours'), 24);
  const points = intParam(sp.get('points'), 240);
  if (!entities.length) return { ok: false, error: 'entities is required' };
  if (entities.length > MAX_HISTORY_ENTITIES)
    return { ok: false, error: `at most ${MAX_HISTORY_ENTITIES} entities` };
  if (!entities.every((e) => ENTITY.test(e))) return { ok: false, error: 'invalid entity id' };
  if (attrs.length > MAX_HISTORY_ATTRS || !attrs.every((a) => ATTR.test(a)))
    return { ok: false, error: 'invalid attrs' };
  if (!(hours >= 1 && hours <= MAX_HISTORY_HOURS))
    return { ok: false, error: `hours must be 1..${MAX_HISTORY_HOURS}` };
  if (!(points >= 20 && points <= 500)) return { ok: false, error: 'points must be 20..500' };
  return { ok: true, entities, attrs, hours, points };
}
