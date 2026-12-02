// What the owner told the twin to leave alone: findings they ignored (with a reason) or snoozed, and when the plan was last synced from Home Assistant.
// It lives in the plan (`plan.twin`) so it is exported, imported, duplicated and undone with the plan, and a guest link never carries it. Pure.
import { isRecord } from '@/core/utils/guards.utils';
import {
  addDays,
  daysBetween,
  isDay,
  type Day,
} from '@/features/maintenance/domain/maintenance-dates.utils';
import type { Plan } from '@/features/plans/domain/plan.model';

export type TwinIgnore = { reason?: string; at: Day };
export type Twin = {
  /** Findings the owner decided are fine, by finding id (`kind:subject`). */
  ignored?: Record<string, TwinIgnore>;
  /** Findings put off until a day (by id). Past days are dropped on the next change. */
  snoozed?: Record<string, Day>;
  /** When the plan was last synced from Home Assistant (ISO 8601). */
  syncedAt?: string;
};

export const MAX_TWIN_ENTRIES = 500;
const REASON_MAX = 80;
export const FINDING_ID = /^[a-z][a-z-]{1,23}:[A-Za-z0-9_.:+-]{1,200}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]{5,12}Z?$/;

const reasonOf = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, REASON_MAX);
  return t || undefined;
};

/** The stored twin data made valid and bounded. Undefined when nothing is left, so a plan without any stays without the field. */
export function sanitizeTwin(raw: unknown): Twin | undefined {
  if (!isRecord(raw)) return undefined;
  const ignored: Record<string, TwinIgnore> = {};
  if (isRecord(raw.ignored))
    for (const [id, v] of Object.entries(raw.ignored)) {
      if (Object.keys(ignored).length >= MAX_TWIN_ENTRIES) break;
      if (!FINDING_ID.test(id) || !isRecord(v) || !isDay(v.at)) continue;
      const reason = reasonOf(v.reason);
      ignored[id] = { at: v.at, ...(reason ? { reason } : {}) };
    }
  const snoozed: Record<string, Day> = {};
  if (isRecord(raw.snoozed))
    for (const [id, day] of Object.entries(raw.snoozed))
      if (Object.keys(snoozed).length < MAX_TWIN_ENTRIES && FINDING_ID.test(id) && isDay(day))
        snoozed[id] = day;
  const syncedAt =
    typeof raw.syncedAt === 'string' && ISO.test(raw.syncedAt) ? raw.syncedAt : undefined;
  const out: Twin = {
    ...(Object.keys(ignored).length ? { ignored } : {}),
    ...(Object.keys(snoozed).length ? { snoozed } : {}),
    ...(syncedAt ? { syncedAt } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** A plan loaded from anywhere: its twin data is made valid. The same object when it already is. */
export function withTwin(plan: Plan): Plan {
  if (plan.twin === undefined) return plan;
  const clean = sanitizeTwin(plan.twin);
  if (JSON.stringify(clean) === JSON.stringify(plan.twin)) return plan;
  const { twin: _dropped, ...rest } = plan;
  return clean ? { ...rest, twin: clean } : rest;
}

function withData(plan: Plan, data: Twin): Plan {
  const clean = sanitizeTwin(data);
  const { twin: _old, ...rest } = plan;
  return clean ? { ...rest, twin: clean } : rest;
}

const liveSnoozes = (snoozed: Twin['snoozed'], today: Day): Twin['snoozed'] =>
  snoozed
    ? Object.fromEntries(Object.entries(snoozed).filter(([, day]) => daysBetween(today, day) > 0))
    : undefined;

/** Whether a finding is ignored for good or snoozed past `today`. */
export function isQuiet(twin: Twin | undefined, id: string, today: Day): boolean {
  if (!twin) return false;
  if (twin.ignored?.[id]) return true;
  const until = twin.snoozed?.[id];
  return until !== undefined && daysBetween(today, until) > 0;
}

export function ignoreIn(plan: Plan, ids: readonly string[], today: Day, reason?: string): Plan {
  const fresh = ids.filter((id) => FINDING_ID.test(id) && !plan.twin?.ignored?.[id]);
  if (!fresh.length) return plan;
  const why = reasonOf(reason);
  const ignored = { ...plan.twin?.ignored };
  for (const id of fresh) ignored[id] = { at: today, ...(why ? { reason: why } : {}) };
  return withData(plan, { ...plan.twin, ignored });
}

export function snoozeIn(plan: Plan, ids: readonly string[], today: Day, days: number): Plan {
  const valid = ids.filter((id) => FINDING_ID.test(id));
  if (!valid.length) return plan;
  const until = addDays(today, Math.max(1, Math.trunc(days)));
  const snoozed = { ...liveSnoozes(plan.twin?.snoozed, today) };
  for (const id of valid) snoozed[id] = until;
  return withData(plan, { ...plan.twin, snoozed });
}

/** Put an ignored or snoozed finding back in the list. */
export function restoreIn(plan: Plan, id: string): Plan {
  const t = plan.twin;
  if (!t || (!t.ignored?.[id] && !t.snoozed?.[id])) return plan;
  const { [id]: _i, ...ignored } = t.ignored ?? {};
  const { [id]: _s, ...snoozed } = t.snoozed ?? {};
  return withData(plan, { ...t, ignored, snoozed });
}

export const markSynced = (plan: Plan, iso: string): Plan =>
  withData(plan, { ...plan.twin, syncedAt: iso });
