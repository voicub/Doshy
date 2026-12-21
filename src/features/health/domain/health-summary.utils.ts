// What a person's health looks like right now, from the Home Assistant states of the entities discovery found: today's values, goal progress, the motion activity,
// last night's sleep, and how fresh the data is (age of the phone's last report and a stale flag). Pure: the clock comes in, nothing is stored, no value leaves this call.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { isUsable } from './health-entity.utils';
import {
  ACTIVITY_WORDS,
  METRIC_BY_ID,
  RING_METRICS,
  type ActivityWord,
} from './health-metrics.constants';
import { asPercent, display, parseNumber, toBase, type Shown } from './health-units.utils';
import type { HealthGoals, HealthStates, MetricId, PersonHealth, UnitSystem } from './health.model';

const HOUR = 3_600_000;
/** The phone's last report is "stale" after this long (it reports when iOS lets it: hours of silence are normal overnight, a day is not). */
export const STALE_PHONE_MS = 6 * HOUR;

export type MetricReading = {
  metric: MetricId;
  entity: string;
  available: boolean;
  /** In the base unit of the metric (`METRIC_BY_ID[metric].base`); null for words, moments and silent sensors. */
  value: number | null;
  /** The state text, lower case, for words (`walking`) and moments (an ISO time); undefined for numbers. */
  text?: string;
  /** The number as the owner reads it (unit system applied); null with `value`. */
  shown: Shown | null;
  /** ms since 1970 of the sensor's last report (`last_reported`, else `last_updated`, else `last_changed`); null when Home Assistant gave none. */
  updatedAt: number | null;
  ageMs: number | null;
  /** Older than the metric's own limit (`staleHours` in the table). */
  stale: boolean;
  /** A total since midnight whose last report is from before this local day: it still shows yesterday's total. */
  carried: boolean;
};

export type GoalSource = 'owner' | 'phone' | 'default';

export type Ring = {
  metric: MetricId;
  value: number;
  goal: number;
  /** 0..1 for the arc. */
  progress: number;
  /** Unclamped value over goal (1.4 = 140 percent): a second lap, or "goal reached" text. */
  ratio: number;
  reached: boolean;
  goalSource: GoalSource;
  carried: boolean;
};

export type SleepNight = {
  /** Minutes asleep (the `sleep` metric, else the stages added up); null when only stages' parts exist and no total. */
  asleepMin: number | null;
  inBedMin: number | null;
  /** Minutes per stage, absent stages left out. */
  stages: Partial<Record<'awake' | 'core' | 'deep' | 'rem', number>>;
  start: number | null;
  end: number | null;
  score: number | null;
};

export type Freshness = {
  /** Most recent report of any of the person's sensors, including the phone's battery. */
  updatedAt: number | null;
  ageMs: number | null;
  stale: boolean;
  /** Phone battery, percent; null when the phone's battery sensor was not found. */
  battery: number | null;
};

export type HealthSummary = {
  person: PersonHealth['person'];
  readings: Partial<Record<MetricId, MetricReading>>;
  /** The motion activity word; null when there is no activity sensor or it says nothing. */
  activity: ActivityWord | null;
  rings: Ring[];
  sleep: SleepNight | null;
  freshness: Freshness;
  /** Metrics with an entity / with a reading / whose entity exists but is silent. */
  found: number;
  live: number;
  unavailable: MetricId[];
};

export type SummaryOptions = { now?: number; system?: UnitSystem; stalePhoneMs?: number };

/** Local midnight at or before `ms`. */
export function dayStart(ms: number, tzMin?: number): number {
  if (tzMin === undefined) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  const local = ms + tzMin * 60_000;
  return local - (((local % 86_400_000) + 86_400_000) % 86_400_000) - tzMin * 60_000;
}

const stamp = (st: HAState): number | null => {
  const t = Date.parse(st.last_reported ?? st.last_updated ?? st.last_changed ?? '');
  return Number.isFinite(t) ? t : null;
};

/** Apple and Android words for what the phone's motion sensor says, as one of five. */
export function activityWord(state: string | undefined): ActivityWord | null {
  const s = (state ?? '').trim().toLowerCase();
  if (!s || s === 'unavailable' || s === 'unknown') return null;
  const alias: Record<string, ActivityWord> = {
    still: 'stationary',
    on_foot: 'walking',
    in_vehicle: 'automotive',
    on_bicycle: 'cycling',
    tilting: 'unknown',
  };
  const w = alias[s] ?? s;
  return (ACTIVITY_WORDS as readonly string[]).includes(w) ? (w as ActivityWord) : 'unknown';
}

function readOne(
  metric: MetricId,
  entity: string,
  st: HAState | undefined,
  now: number,
  system: UnitSystem,
): MetricReading {
  const def = METRIC_BY_ID[metric];
  const updatedAt = st ? stamp(st) : null;
  const ageMs = updatedAt === null ? null : Math.max(0, now - updatedAt);
  const base: MetricReading = {
    metric,
    entity,
    available: isUsable(st),
    value: null,
    shown: null,
    updatedAt,
    ageMs,
    stale: ageMs !== null && def.staleHours !== undefined && ageMs > def.staleHours * HOUR,
    carried: def.kind === 'cumulative' && updatedAt !== null && updatedAt < dayStart(now),
  };
  if (!st || !base.available) return base;
  if (def.base === 'text' || def.base === 'timestamp')
    return { ...base, text: st.state.trim().toLowerCase() };
  const n = parseNumber(st.state);
  if (n === null) return { ...base, available: false };
  const raw = def.base === 'pct' ? asPercent(n) : n;
  const value = toBase(def.base, raw, st.attributes.unit_of_measurement);
  if (value === null) return { ...base, available: false };
  return { ...base, value, shown: display(def.base, value, system) };
}

/** The goal of a ring: the owner's (base unit), else the phone's own goal sensor, else the table's default. Undefined when the metric has none. */
export function goalOf(
  metric: MetricId,
  goals: HealthGoals,
  readings: Partial<Record<MetricId, MetricReading>>,
): { goal: number; source: GoalSource } | undefined {
  const own = goals[metric];
  if (typeof own === 'number' && own > 0) return { goal: own, source: 'owner' };
  const from = RING_METRICS.find((r) => r.id === metric)?.goalFrom;
  const phone = from ? readings[from]?.value : null;
  if (typeof phone === 'number' && phone > 0) return { goal: phone, source: 'phone' };
  const fallback = METRIC_BY_ID[metric].goal;
  return fallback ? { goal: fallback, source: 'default' } : undefined;
}

function sleepOf(r: Partial<Record<MetricId, MetricReading>>): SleepNight | null {
  const v = (id: MetricId): number | null => r[id]?.value ?? null;
  const t = (id: MetricId): number | null => {
    const iso = r[id]?.text;
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(ms) ? ms : null;
  };
  const stages: SleepNight['stages'] = {};
  for (const [k, id] of [
    ['awake', 'awake'],
    ['core', 'sleep_core'],
    ['deep', 'sleep_deep'],
    ['rem', 'sleep_rem'],
  ] as const) {
    const x = v(id);
    if (x !== null) stages[k] = x;
  }
  const slept = (stages.core ?? 0) + (stages.deep ?? 0) + (stages.rem ?? 0);
  const asleepMin = v('sleep') ?? (slept > 0 ? slept : null);
  const night = {
    asleepMin,
    inBedMin: v('in_bed'),
    stages,
    start: t('sleep_start'),
    end: t('sleep_end'),
    score: v('sleep_score'),
  };
  const any =
    asleepMin !== null ||
    night.inBedMin !== null ||
    Object.keys(stages).length > 0 ||
    night.score !== null;
  return any ? night : null;
}

/** Today's picture of one person. `goals` are in base units (steps, metres, kcal, minutes, hours, ml). */
export function summarise(
  health: PersonHealth,
  states: HealthStates,
  goals: HealthGoals = {},
  opts: SummaryOptions = {},
): HealthSummary {
  const now = opts.now ?? Date.now();
  const system = opts.system ?? 'metric';
  const readings: HealthSummary['readings'] = {};
  for (const m of Object.values(health.metrics))
    if (m) readings[m.metric] = readOne(m.metric, m.entity, states[m.entity], now, system);

  const rings: Ring[] = [];
  for (const { id } of RING_METRICS) {
    const r = readings[id];
    const g = goalOf(id, goals, readings);
    if (!r || r.value === null || !g) continue;
    const ratio = r.value / g.goal;
    rings.push({
      metric: id,
      value: r.value,
      goal: g.goal,
      progress: Math.min(1, Math.max(0, ratio)),
      ratio,
      reached: ratio >= 1,
      goalSource: g.source,
      carried: r.carried,
    });
  }

  const all = Object.values(readings);
  const times = all.map((r) => r.updatedAt).filter((t): t is number => t !== null);
  const updatedAt = times.length ? Math.max(...times) : null;
  const ageMs = updatedAt === null ? null : Math.max(0, now - updatedAt);
  return {
    person: health.person,
    readings,
    activity: activityWord(readings.activity?.text),
    rings,
    sleep: sleepOf(readings),
    freshness: {
      updatedAt,
      ageMs,
      stale: ageMs === null || ageMs > (opts.stalePhoneMs ?? STALE_PHONE_MS),
      battery: readings.battery?.value ?? null,
    },
    found: all.length,
    live: all.filter((r) => r.available).length,
    unavailable: all.filter((r) => !r.available).map((r) => r.metric),
  };
}
