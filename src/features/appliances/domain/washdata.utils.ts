// Pure WashData support (no React, no store).
// WashData (the Home Assistant integration `ha_washdata`) watches a washing machine, dryer or dishwasher through its smart plug, detects cycles,
// recognises the program and estimates the time left. One appliance = one HA device whose entities are `<domain>.<name>_<suffix>`.
// Everything here only READS states; the only things the dashboard ever sends are explicit button presses and a program choice (src/features/appliances/presentation/wash-card.tsx).
import type { HAState } from '@/features/devices/domain/ha-state.model';

export type States = Record<string, HAState | undefined>;

export type WashKind = 'washer' | 'dryer' | 'dishwasher' | 'pump' | 'other';
export type WashState =
  | 'off'
  | 'idle'
  | 'starting'
  | 'running'
  | 'paused'
  | 'user_paused'
  | 'ending'
  | 'finished'
  | 'anti_wrinkle'
  | 'interrupted'
  | 'force_stopped'
  | 'clean'
  | 'delay_wait'
  | 'unknown'
  | 'unavailable';
/** What the appliance is doing, in the few classes the UI colours: running (incl. starting and the end wait), paused, done, waiting for its start time, problem, idle, off / no reading. */
export type WashPhase = 'idle' | 'running' | 'paused' | 'done' | 'waiting' | 'problem' | 'off';
export type WashTone = 'run' | 'paused' | 'done' | 'problem' | 'muted';

/** The entities WashData creates for one appliance, by domain: `<domain>.<name>_<suffix>`. */
const SUFFIXES: Record<string, readonly string[]> = {
  sensor: [
    'state',
    'program',
    'current_phase',
    'time_remaining',
    'elapsed_time',
    'total_duration',
    'progress',
    'current_power',
    'cycle_count',
    'energy_total',
    'last_cycle_duration',
    'last_cycle_energy',
    'last_cycle_cost',
    'last_cycle_start',
    'suggested_settings_available',
    'pump_runs_last_24_h',
  ],
  binary_sensor: ['running', 'maintenance_due'],
  select: ['cycle_program'],
  button: [
    'pause_cycle',
    'resume_cycle',
    'force_end_cycle',
    'mark_unloaded',
    'record_cycle_start',
    'record_cycle_stop',
  ],
};
const LONGEST_FIRST: [string, string][] = Object.entries(SUFFIXES)
  .flatMap(([d, list]) => list.map((s): [string, string] => [d, s]))
  .sort((a, b) => b[1].length - a[1].length);
/** What makes a device a WashData one: at least three of these must exist under one name (so an unrelated `sensor.x_progress` is not mistaken for it). */
const CORE = [
  'sensor.state',
  'sensor.time_remaining',
  'sensor.progress',
  'binary_sensor.running',
  'sensor.program',
  'sensor.cycle_count',
  'sensor.current_phase',
];
const MIN_CORE = 3;

export const STATES: readonly WashState[] = [
  'off',
  'idle',
  'starting',
  'running',
  'paused',
  'user_paused',
  'ending',
  'finished',
  'anti_wrinkle',
  'interrupted',
  'force_stopped',
  'clean',
  'delay_wait',
  'unknown',
  'unavailable',
];
export const ACTIVE: readonly WashState[] = [
  'starting',
  'running',
  'paused',
  'user_paused',
  'ending',
];
export const ENDED: readonly WashState[] = ['finished', 'clean', 'anti_wrinkle'];

export type WashDevice = {
  /** The shared name: `bathroom_washing_machine` for `sensor.bathroom_washing_machine_state`. */
  base: string;
  /** "Washing Machine": the state sensor's name without " State". */
  name: string;
  kind: WashKind;
  /** The entity an item links to (`sensor.<base>_state`; another member of the family when that one is missing). Any entity of the family links the whole device. */
  anchor: string;
  /** Entity ids of the family that exist. */
  entities: string[];
};

/** `["sensor", "bathroom_washing_machine_state"]` -> the base name, when the entity id ends in one of the WashData suffixes. */
export function baseOf(entityId: string): string | undefined {
  const dot = entityId.indexOf('.');
  if (dot < 1) return undefined;
  const domain = entityId.slice(0, dot);
  const object = entityId.slice(dot + 1);
  for (const [d, s] of LONGEST_FIRST) {
    if (d === domain && object.length > s.length + 1 && object.endsWith(`_${s}`))
      return object.slice(0, -(s.length + 1));
  }
  return undefined;
}

/** Is this entity id shaped like a WashData one? Cheap, for deciding whether an item needs the full look-up. */
export const isWashLike = (entityId: string | undefined): boolean =>
  !!entityId && baseOf(entityId) !== undefined;

export const washEntityId = (domain: string, base: string, suffix: string) =>
  `${domain}.${base}_${suffix}`;
export const present = (
  s: States,
  domain: string,
  base: string,
  suffix: string,
): HAState | undefined => s[washEntityId(domain, base, suffix)];

const titleCase = (t: string) =>
  t
    .replace(/[_\s]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** "Washing Machine State" -> "Washing Machine" (also for the other members: "... Progress", "... Time Remaining"). */
export function nameOf(s: States, base: string): string {
  for (const [domain, suffix] of LONGEST_FIRST) {
    const st = present(s, domain, base, suffix);
    const f = st?.attributes.friendly_name;
    if (!f) continue;
    const tail = suffix.replace(/_/g, ' ');
    if (f.length > tail.length + 1 && f.toLowerCase().endsWith(` ${tail}`))
      return f.slice(0, -(tail.length + 1)).trim();
  }
  return titleCase(base);
}

/** What the appliance is: its name first ("Dishwasher"; a washer-dryer is a washer), then what it reports (a pump counts its runs, only a dryer tumbles anti-wrinkle, program and phase words). */
export function kindOf(s: States, base: string, name: string): WashKind {
  const text = `${base} ${name}`.toLowerCase();
  if (/dish/.test(text)) return 'dishwasher';
  if (/pump/.test(text)) return 'pump';
  if (/wash|laundry/.test(text)) return 'washer';
  if (/dry|tumble/.test(text)) return 'dryer';
  if (present(s, 'sensor', base, 'pump_runs_last_24_h')) return 'pump';
  const state = present(s, 'sensor', base, 'state')?.state;
  if (state === 'anti_wrinkle') return 'dryer';
  const hint =
    `${present(s, 'sensor', base, 'program')?.state ?? ''} ${present(s, 'sensor', base, 'current_phase')?.state ?? ''}`.toLowerCase();
  if (/dish|glass|intensive|pots/.test(hint)) return 'dishwasher';
  if (/dry|anti.?wrinkle|cool.?down|iron/.test(hint)) return 'dryer';
  if (/rinse|spin|cotton|wool|synthetic|delicate|towel|shirt|duvet|jeans|wash/.test(hint))
    return 'washer';
  return 'other';
}

/** The device named `base`, when enough of its entities exist. */
export function washdataAt(states: States, base: string): WashDevice | undefined {
  let core = 0;
  for (const c of CORE) {
    const [d, s] = c.split('.');
    if (present(states, d, base, s)) core++;
  }
  if (core < MIN_CORE) return undefined;
  const entities = LONGEST_FIRST.map(([d, s]) => washEntityId(d, base, s)).filter((e) => states[e]);
  const name = nameOf(states, base);
  const stateId = washEntityId('sensor', base, 'state');
  return {
    base,
    name,
    kind: kindOf(states, base, name),
    anchor: states[stateId] ? stateId : entities[0],
    entities,
  };
}

/** Every WashData device in the states, by name. Needs at least three of its core entities to count; an appliance with some entities missing or unavailable is still listed. */
export function washdataFamilies(states: States): WashDevice[] {
  const bases = new Set<string>();
  for (const key in states) {
    const b = baseOf(key);
    if (b) bases.add(b);
  }
  return [...bases]
    .flatMap((b) => washdataAt(states, b) ?? [])
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The device an entity belongs to: any of the family's entities (not its smart plug's) resolves to it. Undefined for everything else. */
export function washdataOf(states: States, entityId: string | undefined): WashDevice | undefined {
  const base = entityId ? baseOf(entityId) : undefined;
  return base ? washdataAt(states, base) : undefined;
}

// ---- numbers ----------------------------------------------------------------------------------------------------------------------------------

const MISSING = /^(unknown|unavailable|none)?$/i;
/** A reading as a number; `unknown`, `unavailable`, empty and anything that is not a finite number are undefined. */
export function numberOf(st: HAState | undefined): number | undefined {
  if (!st || MISSING.test(st.state.trim())) return undefined;
  const n = Number(st.state);
  return Number.isFinite(n) ? n : undefined;
}
/** A text reading; the "no value" words are undefined. */
export function textOf(st: HAState | undefined): string | undefined {
  const t = st?.state.trim();
  return t && !MISSING.test(t) ? t : undefined;
}
/** "cotton_40" -> "Cotton 40", "auto_detect" -> "Auto detect"; a name the owner typed ("Eco 50") stays as it is. */
export const programLabel = (p: string): string =>
  /^[a-z0-9_]+$/.test(p) ? p.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : p;
