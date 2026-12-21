// Health of the people in the home: the shapes. Pure types only (no fetch, no React, no stores); the Health panel and the native Lovelace card `doshy-health` share them.
// Nothing here stores a health VALUE: values are read live from Home Assistant states and its history and are never kept by Doshy (docs/health.md).
import type { HAState } from '@/features/devices/domain/ha-state.model';

/** Every metric Doshy can show. The ids are saved (goals, mappings) and typed in YAML by card users: never rename one. */
export const METRIC_IDS = [
  // activity (totals since local midnight)
  'steps',
  'distance',
  'floors',
  'exercise',
  'active_energy',
  'resting_energy',
  'stand_hours',
  'water',
  'move_goal',
  'exercise_goal',
  'stand_goal',
  // motion (phone pedometer)
  'activity',
  'pace',
  'cadence',
  // heart
  'heart_rate',
  'resting_heart_rate',
  'walking_heart_rate',
  'hrv',
  'vo2_max',
  // sleep (last night)
  'sleep',
  'sleep_score',
  'in_bed',
  'awake',
  'sleep_core',
  'sleep_deep',
  'sleep_rem',
  'sleep_start',
  'sleep_end',
  // vitals
  'spo2',
  'respiratory_rate',
  'blood_pressure_systolic',
  'blood_pressure_diastolic',
  'body_temperature',
  'basal_temperature',
  'blood_glucose',
  // body
  'weight',
  'body_fat',
  'lean_mass',
  // other
  'workout',
  // the phone itself (data freshness)
  'battery',
  'phone_update',
] as const;
export type MetricId = (typeof METRIC_IDS)[number];

export type MetricGroup =
  'activity' | 'motion' | 'heart' | 'sleep' | 'vitals' | 'body' | 'other' | 'phone';

/**
 * How a metric behaves over time.
 * `cumulative`: a total since local midnight that resets daily (steps). `instant`: the last reading (heart rate, weight). `state`: a word (activity, workout).
 * `duration`: minutes of something, last night's sleep (it holds all day, a new value arrives with the next night). `timestamp`: a moment (bedtime). `categorical`: a short list of words.
 */
export type MetricKind =
  'cumulative' | 'instant' | 'state' | 'duration' | 'timestamp' | 'categorical';

/** Which way is "more of a good thing" (display colour and goal rings only; never a judgement). `range` means a band, `none` no direction. */
export type GoodDirection = 'up' | 'down' | 'range' | 'none';

/** The unit every value is converted to before it is summed, compared or drawn (`health-units.utils.ts` converts from what Home Assistant reports and to what the owner sees). */
export type BaseUnit =
  | 'steps'
  | 'floors'
  | 'm'
  | 'kg'
  | 'kcal'
  | 'min'
  | 'hours'
  | 'bpm'
  | 'brpm'
  | 'ms'
  | 'pct'
  | 'c'
  | 'mmhg'
  | 'mgdl'
  | 'ml'
  | 'mps'
  | 'stepsPerMin'
  | 'vo2'
  | 'score'
  | 'text'
  | 'timestamp';

export type MetricDef = {
  id: MetricId;
  label: string;
  group: MetricGroup;
  kind: MetricKind;
  base: BaseUnit;
  good: GoodDirection;
  /** The ring goal when the owner set none and the phone reports none (a ring only for metrics that have one). */
  goal?: number;
  /** Object ids end with one of these (a person's prefix and a trailing `_2` do not matter): best name first. A longer match wins over a shorter one across all metrics. */
  names: readonly string[];
  /** Extra tests on `friendly_name` when the object id says little (low confidence only). */
  nameRe?: RegExp;
  /** Home Assistant `device_class` values that fit (a hint, never enough alone to rank high). */
  deviceClasses?: readonly string[];
  /** Typical display range, never a threshold for a warning (the hairline band behind a sparkline). */
  range?: readonly [number, number];
  /** A reading older than this is "stale" (hours); absent: never stale (weight, height). */
  staleHours?: number;
};

export type Confidence = 'high' | 'medium' | 'low' | 'manual';

/** Why an entity was tied to a person. Best first: the registry device of the person's phone, the phone's name, the person's own name, the sensor's friendly name, the device name, a house with one person. */
export type Scope = 'device' | 'tracker' | 'name' | 'friendly' | 'device-name' | 'sole' | 'manual';

/** One entity matched to one metric for one person. `why` is the plain sentence the panel shows under "What Doshy found". It never contains a value. */
export type MetricMatch = {
  metric: MetricId;
  entity: string;
  confidence: Confidence;
  /** 0..1, for ranking. */
  score: number;
  scope: Scope;
  why: string;
  /** The unit Home Assistant reports, as is. */
  unit?: string;
  /** False when the state is `unavailable`, `unknown`, empty or missing: the sensor exists but says nothing. */
  available: boolean;
};

export type PersonRef = { entity: string; name: string };

/** What was found for one person. `metrics` holds the best match per metric (a manual choice wins), `candidates` everything else that could fit, best first (the "Choose sensors" editor lists them). */
export type PersonHealth = {
  person: PersonRef;
  metrics: Partial<Record<MetricId, MetricMatch>>;
  candidates: MetricMatch[];
  /** The trackers, registry devices and name prefixes the search started from (ids only). */
  trackers: string[];
  deviceIds: string[];
  prefixes: string[];
};

export type HealthDiscovery = {
  people: PersonHealth[];
  /** Entities that look like health sensors but could not be tied to one person (several fit equally, or nobody's name is in them). They are offered in the editor. */
  unassigned: MetricMatch[];
};

/** The part of the twin's registry the search needs (`HaRegistry` fits: the structural subset keeps this file free of that feature). */
export type HealthRegistry = {
  devices: readonly { id: string; name: string }[];
  entities: readonly { id: string; deviceId: string | null }[];
};

/** The owner's manual choices: per person (`person.*` id), per metric: an entity id to use, or `null` for "none: do not use anything for this metric". */
export type HealthOverrides = Record<string, Partial<Record<MetricId, string | null>>>;

/** Goals the owner set, per metric (a daily total, or minutes for sleep). Missing: the phone's own goal sensor, else the default of the table. */
export type HealthGoals = Partial<Record<MetricId, number>>;

export type UnitSystem = 'metric' | 'imperial';

export type HealthStates = Record<string, HAState>;
