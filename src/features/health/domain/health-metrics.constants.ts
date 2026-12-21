// The metric table: what each metric is called, how it behaves, which way is good, its default goal and the names, units and classes its entities go by.
// Names come from the Home Assistant Companion app docs (Apple Health sensors, iOS motion sensors, Android Health Connect) and from the integrations people use
// (Withings, Oura, Garmin Connect, Fitbit, Health Auto Export): docs/health.md. Pure.
import { BODY_METRICS, HOURS_WEEK } from './health-metrics-body.constants';
import type { MetricDef, MetricGroup, MetricId } from './health.model';

export const METRICS: readonly MetricDef[] = [
  // ---- activity: totals since local midnight ----
  {
    id: 'steps',
    label: 'Steps',
    group: 'activity',
    kind: 'cumulative',
    base: 'steps',
    good: 'up',
    goal: 8000,
    names: [
      'health_steps',
      'health_connect_daily_steps',
      'daily_steps',
      'step_count',
      'steps_today',
      'steps',
    ],
    nameRe: /\bsteps?\b/i,
    staleHours: 12,
  },
  {
    id: 'distance',
    label: 'Distance',
    group: 'activity',
    kind: 'cumulative',
    base: 'm',
    good: 'up',
    goal: 5000,
    names: [
      'walking_running_distance',
      'health_connect_daily_distance',
      'daily_distance',
      'distance_walked',
      'distance',
    ],
    nameRe: /\bdistance\b/i,
    deviceClasses: ['distance'],
    staleHours: 12,
  },
  {
    id: 'floors',
    label: 'Floors',
    group: 'activity',
    kind: 'cumulative',
    base: 'floors',
    good: 'up',
    goal: 10,
    names: [
      'flights_climbed',
      'health_connect_daily_floors',
      'floors_ascended',
      'floors_climbed',
      'daily_floors',
      'floors',
    ],
    nameRe: /\b(floors?|flights?)\b/i,
    staleHours: 12,
  },
  {
    id: 'exercise',
    label: 'Exercise',
    group: 'activity',
    kind: 'cumulative',
    base: 'min',
    good: 'up',
    goal: 30,
    names: ['exercise_time', 'exercise_minutes', 'exercise_today', 'apple_exercise_time'],
    nameRe: /\bexercise\b/i,
    staleHours: 12,
  },
  {
    id: 'active_energy',
    label: 'Active energy',
    group: 'activity',
    kind: 'cumulative',
    base: 'kcal',
    good: 'up',
    goal: 400,
    names: [
      'active_energy',
      'health_connect_total_active_calories_burned',
      'active_calories',
      'active_calories_burned',
      'active_energy_burned',
      'calories_active',
      'move_calories',
    ],
    nameRe: /\bactive (energy|calories)\b/i,
    staleHours: 12,
  },
  {
    id: 'resting_energy',
    label: 'Resting energy',
    group: 'activity',
    kind: 'cumulative',
    base: 'kcal',
    good: 'none',
    names: ['resting_energy', 'basal_energy', 'basal_energy_burned', 'basal_metabolic_rate'],
    nameRe: /\b(resting|basal) (energy|calories)\b/i,
    staleHours: 12,
  },
  {
    id: 'stand_hours',
    label: 'Stand hours',
    group: 'activity',
    kind: 'cumulative',
    base: 'hours',
    good: 'up',
    goal: 12,
    names: ['stand_hours', 'apple_stand_hour'],
    nameRe: /\bstand hours\b/i,
    staleHours: 12,
  },
  {
    id: 'water',
    label: 'Water',
    group: 'activity',
    kind: 'cumulative',
    base: 'ml',
    good: 'up',
    goal: 2000,
    names: [
      'health_connect_daily_hydration',
      'water_intake',
      'hydration',
      'water',
      'dietary_water',
    ],
    nameRe: /\b(water intake|hydration)\b/i,
    staleHours: 24,
  },
  // the phone's own goal sensors become the default goal of their ring
  {
    id: 'move_goal',
    label: 'Move goal',
    group: 'activity',
    kind: 'instant',
    base: 'kcal',
    good: 'none',
    names: ['move_goal'],
  },
  {
    id: 'exercise_goal',
    label: 'Exercise goal',
    group: 'activity',
    kind: 'instant',
    base: 'min',
    good: 'none',
    names: ['exercise_goal'],
  },
  {
    id: 'stand_goal',
    label: 'Stand goal',
    group: 'activity',
    kind: 'instant',
    base: 'hours',
    good: 'none',
    names: ['stand_goal'],
  },
  // ---- motion: the phone's pedometer and activity recognition ----
  {
    id: 'activity',
    label: 'Activity',
    group: 'motion',
    kind: 'state',
    base: 'text',
    good: 'none',
    names: ['activity', 'activity_state', 'activity_type', 'current_activity'],
    staleHours: 12,
  },
  {
    id: 'pace',
    label: 'Pace',
    group: 'motion',
    kind: 'instant',
    base: 'mps',
    good: 'none',
    names: ['average_active_pace', 'current_pace', 'pace'],
    staleHours: 12,
  },
  {
    id: 'cadence',
    label: 'Cadence',
    group: 'motion',
    kind: 'instant',
    base: 'stepsPerMin',
    good: 'none',
    names: ['current_cadence', 'cadence'],
    staleHours: 12,
  },
  // ---- heart ----
  {
    id: 'heart_rate',
    label: 'Heart rate',
    group: 'heart',
    kind: 'instant',
    base: 'bpm',
    good: 'range',
    range: [50, 100],
    names: ['heart_rate', 'health_connect_heart_rate', 'heartrate', 'pulse', 'heart_rate_avg'],
    nameRe: /\b(heart ?rate|pulse)\b/i,
    staleHours: 24,
  },
  {
    id: 'resting_heart_rate',
    label: 'Resting heart rate',
    group: 'heart',
    kind: 'instant',
    base: 'bpm',
    good: 'down',
    range: [45, 80],
    names: ['resting_heart_rate', 'health_connect_resting_heart_rate', 'heart_rate_resting', 'rhr'],
    nameRe: /\bresting (heart ?rate|hr)\b/i,
    staleHours: HOURS_WEEK,
  },
  {
    id: 'walking_heart_rate',
    label: 'Walking heart rate',
    group: 'heart',
    kind: 'instant',
    base: 'bpm',
    good: 'none',
    names: ['walking_heart_rate_average', 'walking_heart_rate'],
    staleHours: HOURS_WEEK,
  },
  {
    id: 'hrv',
    label: 'Heart rate variability',
    group: 'heart',
    kind: 'instant',
    base: 'ms',
    good: 'up',
    names: ['heart_rate_variability', 'health_connect_heart_rate_variability', 'hrv_rmssd', 'hrv'],
    nameRe: /\b(hrv|heart rate variability)\b/i,
    staleHours: HOURS_WEEK,
  },
  {
    id: 'vo2_max',
    label: 'VO2 max',
    group: 'heart',
    kind: 'instant',
    base: 'vo2',
    good: 'up',
    names: ['vo2_max', 'health_connect_vo2_max', 'vo2max'],
    nameRe: /\bvo2 ?max\b/i,
  },
  ...BODY_METRICS,
];

export const METRIC_BY_ID: Readonly<Record<MetricId, MetricDef>> = Object.fromEntries(
  METRICS.map((m) => [m.id, m]),
) as Record<MetricId, MetricDef>;

export const GROUP_LABEL: Record<MetricGroup, string> = {
  activity: 'Activity',
  motion: 'Motion',
  heart: 'Heart',
  sleep: 'Sleep',
  vitals: 'Vitals',
  body: 'Body',
  other: 'Other',
  phone: 'Phone',
};

/** The activity rings, in order; each ring may take its goal from a phone sensor (the Fitness app's Move, Exercise and Stand goals). */
export const RING_METRICS: readonly { id: MetricId; goalFrom?: MetricId }[] = [
  { id: 'steps' },
  { id: 'active_energy', goalFrom: 'move_goal' },
  { id: 'exercise', goalFrom: 'exercise_goal' },
  { id: 'stand_hours', goalFrom: 'stand_goal' },
  { id: 'floors' },
  { id: 'distance' },
  { id: 'sleep' },
  { id: 'water' },
];

/** Bounds of a goal the owner may type (per metric: 1 up to this many display units of the base unit). */
export const GOAL_MAX: Partial<Record<MetricId, number>> = {
  steps: 100_000,
  distance: 100_000,
  floors: 500,
  exercise: 1440,
  active_energy: 10_000,
  stand_hours: 24,
  water: 20_000,
  sleep: 1440,
};

/** Motion words (Apple, Android) mapped to one of the five the panel draws a glyph for. */
export const ACTIVITY_WORDS = [
  'stationary',
  'walking',
  'running',
  'cycling',
  'automotive',
  'unknown',
] as const;
export type ActivityWord = (typeof ACTIVITY_WORDS)[number];

/** Default heart-rate zone edges as a share of the maximum heart rate (display bands, never medical advice). */
export const HR_ZONE_EDGES = [0.5, 0.6, 0.7, 0.85] as const;
export const HR_ZONE_LABELS = ['Rest', 'Light', 'Moderate', 'Hard', 'Peak'] as const;
export const DEFAULT_MAX_HR = 190;

/** The one line under the panel and the card. */
export const HEALTH_FOOTNOTE = 'For information only, not medical advice.';
