// What the owner chose about health: per person whether it shows, goals and the maximum heart rate, which sensor is which, the unit system and whether values are hidden.
// This is CONFIGURATION only; no health value is ever part of it. The stored shape, its sanitiser and the defaults. Pure.
import { isRecord } from '@/core/utils/guards.utils';
import { GOAL_MAX, METRIC_BY_ID } from './health-metrics.constants';
import type { HealthGoals, HealthOverrides, MetricId, UnitSystem } from './health.model';

export type PersonHealthPrefs = {
  /** The person's own opt-out: false hides their health everywhere in Doshy. Default true. */
  show: boolean;
  /** Daily goals in base units (steps, metres, kcal, minutes, hours, ml). */
  goals: HealthGoals;
  /** Upper heart rate for the zone bands (bpm); absent: the default. */
  maxHr?: number;
};

export type HealthSettings = {
  /** `null`: automatic (hidden in a kiosk, shown elsewhere). */
  hideValues: boolean | null;
  units: UnitSystem;
  /** The activity glyph (walking, running ...) next to a person in the scene and in Who is where. Default on. */
  activityGlyphs: boolean;
  people: Record<string, PersonHealthPrefs>;
  overrides: HealthOverrides;
};

export const defaultHealthSettings = (): HealthSettings => ({
  hideValues: null,
  units: 'metric',
  activityGlyphs: true,
  people: {},
  overrides: {},
});

const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const PERSON = /^person\.[a-z0-9_]+$/;
const MAX_PEOPLE = 40;
export const MAX_HR_RANGE = [100, 230] as const;

const isMetric = (k: string): k is MetricId =>
  Object.prototype.hasOwnProperty.call(METRIC_BY_ID, k);

function parseGoals(raw: unknown): HealthGoals {
  const out: HealthGoals = {};
  if (!isRecord(raw)) return out;
  for (const [k, v] of Object.entries(raw))
    if (isMetric(k) && GOAL_MAX[k] && typeof v === 'number' && Number.isFinite(v) && v > 0)
      out[k] = Math.min(v, GOAL_MAX[k]);
  return out;
}

function parsePrefs(raw: unknown): PersonHealthPrefs {
  const r = isRecord(raw) ? raw : {};
  const prefs: PersonHealthPrefs = { show: r.show !== false, goals: parseGoals(r.goals) };
  if (typeof r.maxHr === 'number' && r.maxHr >= MAX_HR_RANGE[0] && r.maxHr <= MAX_HR_RANGE[1])
    prefs.maxHr = Math.round(r.maxHr);
  return prefs;
}

/** Stored overrides of any shape: only known metrics, only entity ids or null. */
export function parseOverrides(raw: unknown): HealthOverrides {
  const out: HealthOverrides = {};
  if (!isRecord(raw)) return out;
  for (const [person, map] of Object.entries(raw).slice(0, MAX_PEOPLE)) {
    if (!PERSON.test(person) || !isRecord(map)) continue;
    const one: HealthOverrides[string] = {};
    for (const [k, v] of Object.entries(map))
      if (isMetric(k) && (v === null || (typeof v === 'string' && ENTITY.test(v)))) one[k] = v;
    if (Object.keys(one).length) out[person] = one;
  }
  return out;
}

/** Stored settings of any version or shape: every valid field is kept, the rest gets its default. */
export function parseHealthSettings(raw: unknown): HealthSettings {
  const r = isRecord(raw) ? raw : {};
  const people: HealthSettings['people'] = {};
  if (isRecord(r.people))
    for (const [id, v] of Object.entries(r.people).slice(0, MAX_PEOPLE))
      if (PERSON.test(id)) people[id] = parsePrefs(v);
  return {
    hideValues: typeof r.hideValues === 'boolean' ? r.hideValues : null,
    units: r.units === 'imperial' ? 'imperial' : 'metric',
    activityGlyphs: r.activityGlyphs !== false,
    people,
    overrides: parseOverrides(r.overrides),
  };
}

export const prefsOf = (s: Pick<HealthSettings, 'people'>, person: string): PersonHealthPrefs =>
  s.people[person] ?? { show: true, goals: {} };
