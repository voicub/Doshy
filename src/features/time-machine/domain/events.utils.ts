// The event feed, the meaning: turn a logbook line (entity, new state) into "Kitchen window opened", group lines per room or device, and cut them into swimlanes. Pure.
import type { LogEntry } from './events.model';

export type EventKind =
  | 'open'
  | 'close'
  | 'motion'
  | 'still'
  | 'on'
  | 'off'
  | 'heat'
  | 'idle'
  | 'lock'
  | 'unlock'
  | 'home'
  | 'away'
  | 'play'
  | 'stop'
  | 'alert'
  | 'ok'
  | 'other';

/** The filter chips of the panel: each lists the kinds it stands for. */
export const EVENT_FILTERS = [
  { id: 'doors', label: 'Doors and windows', kinds: ['open', 'close', 'lock', 'unlock'] },
  { id: 'motion', label: 'Motion and presence', kinds: ['motion', 'still', 'home', 'away'] },
  { id: 'devices', label: 'Appliances and lights', kinds: ['on', 'off', 'play', 'stop'] },
  { id: 'heating', label: 'Heating', kinds: ['heat', 'idle'] },
  { id: 'alerts', label: 'Alerts', kinds: ['alert', 'ok'] },
] as const satisfies readonly { id: string; label: string; kinds: readonly EventKind[] }[];
export type EventFilterId = (typeof EVENT_FILTERS)[number]['id'];

export type TwinEvent = {
  t: number;
  entity: string;
  kind: EventKind;
  /** "Kitchen window opened". */
  text: string;
  /** What caused it, when Home Assistant says ("Night schedule"). */
  by?: string;
  state: string;
  /** The state before, when this entity's earlier line is in the same list. */
  prev?: string;
};

export type EntityInfo = { name: string; deviceClass?: string };

const OPENINGS = ['door', 'window', 'garage_door', 'opening', 'lock'];
const MOTION = ['motion', 'occupancy', 'presence', 'moving'];
const ALERTS = [
  'moisture',
  'smoke',
  'gas',
  'carbon_monoxide',
  'safety',
  'problem',
  'tamper',
  'heat',
  'cold',
];

const domainOf = (id: string): string => id.slice(0, id.indexOf('.'));
const isBad = (s: string) => s === 'unavailable' || s === 'unknown';

type Meaning = { kind: EventKind; verb: string } | null;

function binary(on: boolean, dc: string | undefined): Meaning {
  if (dc && OPENINGS.includes(dc))
    return on ? { kind: 'open', verb: 'opened' } : { kind: 'close', verb: 'closed' };
  if (dc && MOTION.includes(dc))
    return on ? { kind: 'motion', verb: 'saw motion' } : { kind: 'still', verb: 'went still' };
  if (dc && ALERTS.includes(dc))
    return on ? { kind: 'alert', verb: 'raised an alert' } : { kind: 'ok', verb: 'cleared' };
  return on ? { kind: 'on', verb: 'turned on' } : { kind: 'off', verb: 'turned off' };
}

/** What a state change means in words; null for changes that are noise (unavailable, unknown, a sensor's reading). */
export function meaning(entity: string, state: string, info?: EntityInfo): Meaning {
  if (isBad(state)) return null;
  const d = domainOf(entity);
  const dc = info?.deviceClass;
  switch (d) {
    case 'binary_sensor':
      return binary(state === 'on', dc);
    case 'cover':
      if (state === 'open') return { kind: 'open', verb: 'opened' };
      if (state === 'closed') return { kind: 'close', verb: 'closed' };
      return state === 'opening' || state === 'closing'
        ? null
        : { kind: 'other', verb: `is ${state}` };
    case 'lock':
      if (state === 'locked') return { kind: 'lock', verb: 'locked' };
      return state === 'unlocked' ? { kind: 'unlock', verb: 'unlocked' } : null;
    case 'light':
    case 'switch':
    case 'fan':
    case 'input_boolean':
    case 'humidifier':
      return binary(state === 'on', undefined);
    case 'climate':
      return state === 'off'
        ? { kind: 'idle', verb: 'turned off' }
        : { kind: 'heat', verb: `set to ${state}` };
    case 'person':
    case 'device_tracker':
      if (state === 'home') return { kind: 'home', verb: 'came home' };
      return { kind: 'away', verb: state === 'not_home' ? 'left home' : `is at ${state}` };
    case 'media_player':
      if (state === 'playing') return { kind: 'play', verb: 'started playing' };
      return state === 'off' || state === 'idle' || state === 'paused' || state === 'standby'
        ? { kind: 'stop', verb: state === 'paused' ? 'paused' : 'stopped' }
        : null;
    case 'alarm_control_panel':
      return state.startsWith('armed')
        ? { kind: 'lock', verb: 'was armed' }
        : state === 'disarmed'
          ? { kind: 'unlock', verb: 'was disarmed' }
          : state === 'triggered'
            ? { kind: 'alert', verb: 'went off' }
            : null;
    default:
      return null; // a sensor's reading is a series, not an event
  }
}

/** Logbook lines as events, oldest first: noise dropped, repeats of the same state dropped, `prev` filled from the same entity's earlier line. */
export function toEvents(
  entries: readonly LogEntry[],
  info: (entity: string) => EntityInfo | undefined,
): TwinEvent[] {
  const last: Record<string, string> = {};
  const out: TwinEvent[] = [];
  for (const e of [...entries].sort((a, b) => a.t - b.t)) {
    const prev = last[e.entity];
    last[e.entity] = e.state;
    if (prev === e.state) continue;
    const i = info(e.entity);
    const m = meaning(e.entity, e.state, i);
    if (!m) continue;
    const name = i?.name ?? e.entity;
    out.push({
      t: e.t,
      entity: e.entity,
      kind: m.kind,
      text: `${name} ${m.verb}`,
      state: e.state,
      ...(prev !== undefined && { prev }),
      ...(e.by && { by: e.by }),
    });
  }
  return out;
}

/** Events whose kind a filter chip stands for; no chip chosen = all. */
export function filterEvents(
  events: readonly TwinEvent[],
  chosen: readonly EventFilterId[],
): TwinEvent[] {
  if (!chosen.length) return [...events];
  const kinds = new Set<EventKind>();
  for (const f of EVENT_FILTERS) if (chosen.includes(f.id)) for (const k of f.kinds) kinds.add(k);
  return events.filter((e) => kinds.has(e.kind));
}

export type Lane = { entity: string; name: string; events: TwinEvent[] };

/** One lane per entity that has events, busiest first (at most `max`); for the mini timelines. */
export function lanes(
  events: readonly TwinEvent[],
  info: (entity: string) => EntityInfo | undefined,
  max = 12,
): Lane[] {
  const by: Record<string, TwinEvent[]> = {};
  for (const e of events) (by[e.entity] ??= []).push(e);
  return Object.entries(by)
    .map(([entity, list]) => ({ entity, name: info(entity)?.name ?? entity, events: list }))
    .sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name))
    .slice(0, max);
}

/** The first event strictly after (or before) `t`, for "step by event"; undefined at the ends. */
export function neighbourEvent(
  events: readonly TwinEvent[],
  t: number,
  dir: 1 | -1,
): TwinEvent | undefined {
  if (dir === 1) return events.find((e) => e.t > t + 500);
  for (let i = events.length - 1; i >= 0; i--) if (events[i].t < t - 500) return events[i];
  return undefined;
}

/** The filter chip a kind belongs to (also the colour group of its dot). */
export function filterOf(kind: EventKind): EventFilterId {
  return (
    EVENT_FILTERS.find((f) => (f.kinds as readonly EventKind[]).includes(kind))?.id ?? 'devices'
  );
}
