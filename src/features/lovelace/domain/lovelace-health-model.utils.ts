import {
  display,
  formatAge,
  formatMinutes,
  formatNumber,
  formatReading,
  MASK,
  METRIC_BY_ID,
  RING_METRICS,
  summarise,
  type ActivityWord,
  type HealthGoals,
  type HealthStates,
  type HealthSummary,
  type MetricId,
  type MetricMatch,
  type PersonHealth,
  type Ring,
  type SleepNight,
  type UnitSystem,
} from '@/features/lovelace/domain/health.adapter';
import type { Variant } from '@/features/lovelace/domain/lovelace-health-config.utils';
import type { HassEntity } from '@/features/lovelace/domain/lovelace-hass.model';
import { initialsOf } from '@/features/lovelace/domain/lovelace-media-people.utils';

// The card's view of one person: what the rings, tiles, sleep plate and header show, as text and fractions. Built from the pure health summary. A HIDDEN person (hide_values, not
// yet revealed) gets no value at all: every number, goal, fraction, stage and clock time is withheld here, so no markup, label or tooltip downstream can leak one. Pure.

/** What a hidden or silent value reads as. */
export const DASH = MASK;

export type TileView = {
  metric: MetricId;
  label: string;
  entity: string;
  /** a dash when the sensor is silent or the values are hidden. */
  text: string;
  unit: string;
  /** The sensor says something now. */
  live: boolean;
  stale: boolean;
  /** 0..1 of the goal, when the metric has a ring. */
  progress?: number;
  goalText?: string;
};

export type RingView = {
  metric: MetricId;
  label: string;
  entity: string;
  progress: number;
  reached: boolean;
  text: string;
  unit: string;
  goalText: string;
};

export type StageView = {
  key: 'deep' | 'core' | 'rem' | 'awake';
  label: string;
  minutes: number;
  text: string;
};

export type SleepView = {
  asleep: string;
  inBed?: string;
  score?: string;
  start?: string;
  end?: string;
  stages: StageView[];
  /** The entity of the total, for the tap action. */
  entity?: string;
};

export type EmptyView = { title: string; lines: string[] };

export type PersonView = {
  id: string;
  name: string;
  initials: string;
  picture?: string;
  hidden: boolean;
  activity: { word: ActivityWord; label: string } | null;
  /** "Updated 4 min ago"; empty when the card was told not to say it or nothing reported. */
  fresh: { text: string; stale: boolean };
  rings: RingView[];
  /** Every metric found, by id: the variants pick from it. */
  byMetric: Partial<Record<MetricId, TileView>>;
  sleep: SleepView | null;
  /** Every entity the person's data comes from (the card watches them). */
  entities: string[];
  empty: EmptyView | null;
  summary: HealthSummary;
};

export type ViewOptions = {
  system: UnitSystem;
  goals: HealthGoals;
  now: number;
  hidden: boolean;
  variant: Variant;
  /** the metrics the owner asked for (empty: the variant's own) */
  metrics: readonly MetricId[];
};

const ACTIVITY_LABEL: Record<ActivityWord, string> = {
  stationary: 'Still',
  walking: 'Walking',
  running: 'Running',
  cycling: 'Cycling',
  automotive: 'In a vehicle',
  unknown: 'Moving',
};

/** The rings and tiles a variant draws when the owner picked none. */
export const DEFAULT_METRICS: Record<Variant, readonly MetricId[]> = {
  rings: ['steps', 'active_energy', 'exercise', 'floors', 'distance'],
  summary: ['steps', 'distance', 'floors', 'heart_rate', 'sleep'],
  sleep: ['sleep'],
  trend: ['steps', 'heart_rate'],
  compact: ['steps', 'heart_rate'],
};

export const metricsFor = (variant: Variant, asked: readonly MetricId[]): readonly MetricId[] =>
  asked.length ? asked : DEFAULT_METRICS[variant];

/** A base value as the owner reads it: `6,214`, `5.61 km`, `7 h 12 min`. */
export function baseText(metric: MetricId, v: number, system: UnitSystem): string {
  const def = METRIC_BY_ID[metric];
  if (def.kind === 'duration' && def.base === 'min') return formatMinutes(v);
  const s = display(def.base, v, system);
  return `${formatNumber(s.value, s.digits)}${s.unit ? ` ${s.unit}` : ''}`;
}

/** `of 8,000`, `of 5 km`, `of 8 h`: a goal as the owner reads it. */
export const goalText = (metric: MetricId, goal: number, system: UnitSystem): string =>
  `of ${baseText(metric, goal, system)}`;

function tileOf(s: HealthSummary, metric: MetricId, o: ViewOptions): TileView {
  const r = s.readings[metric];
  const def = METRIC_BY_ID[metric];
  const ring = s.rings.find((x) => x.metric === metric);
  const shown = !o.hidden && r?.available ? formatReading(r, o.system === 'imperial') : null;
  return {
    metric,
    label: def.label,
    entity: r?.entity ?? '',
    text: shown?.text ?? DASH,
    unit: shown?.unit ?? '',
    live: !!r?.available,
    stale: !!r?.stale || !!r?.carried,
    ...(ring && !o.hidden
      ? { progress: ring.progress, goalText: goalText(metric, ring.goal, o.system) }
      : {}),
  };
}

function ringView(ring: Ring, s: HealthSummary, o: ViewOptions): RingView {
  const t = tileOf(s, ring.metric, o);
  return {
    metric: ring.metric,
    label: t.label,
    entity: t.entity,
    progress: o.hidden ? 0 : ring.progress,
    reached: !o.hidden && ring.reached,
    text: t.text,
    unit: t.unit,
    goalText: o.hidden ? '' : goalText(ring.metric, ring.goal, o.system),
  };
}

const STAGES: readonly { key: StageView['key']; label: string }[] = [
  { key: 'deep', label: 'Deep' },
  { key: 'core', label: 'Core' },
  { key: 'rem', label: 'REM' },
  { key: 'awake', label: 'Awake' },
];

const clock = (ms: number | null): string | undefined =>
  ms === null
    ? undefined
    : new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function sleepView(
  n: SleepNight | null,
  entity: string | undefined,
  hidden: boolean,
): SleepView | null {
  if (!n || hidden) return null;
  const stages = STAGES.flatMap(({ key, label }) => {
    const minutes = n.stages[key];
    return minutes === undefined || minutes <= 0
      ? []
      : [{ key, label, minutes, text: formatMinutes(minutes) }];
  });
  return {
    asleep: n.asleepMin === null ? DASH : formatMinutes(n.asleepMin),
    ...(n.inBedMin !== null ? { inBed: formatMinutes(n.inBedMin) } : {}),
    ...(n.score !== null ? { score: formatNumber(n.score) } : {}),
    ...(clock(n.start) ? { start: clock(n.start) } : {}),
    ...(clock(n.end) ? { end: clock(n.end) } : {}),
    stages,
    ...(entity ? { entity } : {}),
  };
}

const list = (xs: readonly string[]): string => xs.join(', ');

/** how many sensors without an owner the empty state names */
const MAX_LOOSE = 5;

const HINT_NONE = [
  'Turn on Apple Health sensors in the Companion app (Settings, Companion app, Sensors, Apple Health Sensors), then allow access.',
  'Or add sensors from Health Auto Export, Withings, Garmin or another source, and choose them under Sensors in this card.',
];

/** Plain words for a person Doshy cannot draw anything for yet: nothing found, or only sensors that say nothing. Never a value. */
function emptyOf(name: string, s: HealthSummary, loose: readonly MetricMatch[]): EmptyView | null {
  if (s.found === 0) {
    const ids = loose
      .slice(0, MAX_LOOSE)
      .map((x) => `${x.entity} (${METRIC_BY_ID[x.metric].label.toLowerCase()})`);
    const maybe = ids.length
      ? [
          `Health sensors that belong to nobody yet: ${list(ids)}. Choose one under Sensors in this card to use it.`,
        ]
      : [];
    return { title: `No health sensors found for ${name}.`, lines: [...HINT_NONE, ...maybe] };
  }
  if (s.live === 0) {
    const labels = s.unavailable.map((m) => METRIC_BY_ID[m].label.toLowerCase());
    return {
      title: `${name}'s health sensors are not reporting.`,
      lines: [
        `Found but unavailable: ${list(labels)}.`,
        'Apple Health shows unavailable when access was not allowed or there is no data yet.',
      ],
    };
  }
  return null;
}

export type PersonInput = {
  health: PersonHealth;
  states: HealthStates;
  /** `person.*` state, for the picture */
  person: HassEntity | undefined;
  /** health sensors the search found that belong to nobody (ids only: offered when this person has none) */
  loose?: readonly MetricMatch[];
};

/** The view of one person for the card. */
export function personView(inp: PersonInput, o: ViewOptions): PersonView {
  const { health } = inp;
  const s = summarise(health, inp.states, o.goals, { now: o.now, system: o.system });
  const byMetric: PersonView['byMetric'] = {};
  for (const id of Object.keys(s.readings) as MetricId[]) byMetric[id] = tileOf(s, id, o);
  const wanted = new Set(metricsFor(o.variant, o.metrics));
  const ringOrder = RING_METRICS.map((r) => r.id);
  const rings = s.rings
    .filter((r) => wanted.has(r.metric))
    .sort((a, b) => ringOrder.indexOf(a.metric) - ringOrder.indexOf(b.metric))
    .map((r) => ringView(r, s, o));
  const age = s.freshness.ageMs;
  const pic = inp.person?.attributes.entity_picture;
  const name = health.person.name;
  const base: Omit<PersonView, 'empty'> = {
    id: health.person.entity,
    name,
    initials: initialsOf(name),
    ...(typeof pic === 'string' && pic ? { picture: pic } : {}),
    hidden: o.hidden,
    activity:
      !o.hidden && s.activity && s.activity !== 'unknown'
        ? { word: s.activity, label: ACTIVITY_LABEL[s.activity] }
        : null,
    fresh: { text: age === null ? '' : `Updated ${formatAge(age)}`, stale: s.freshness.stale },
    rings,
    byMetric,
    sleep: sleepView(s.sleep, s.readings.sleep?.entity, o.hidden),
    entities: [...new Set(Object.values(s.readings).map((r) => r.entity))],
    summary: s,
  };
  return { ...base, empty: emptyOf(name, s, inp.loose ?? []) };
}
