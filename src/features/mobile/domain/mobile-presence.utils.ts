// The Presence card's pure parts (docs/mobile.md, "Presence"): who is home from the people's states, which room they are in (the 3D home's own resolver when a plan
// is linked), the 24 hour home/away timeline from Home Assistant's history, and the arrivals and departures feed with "12 min ago" words.
// Pure: no React, no fetch. Unknown and unavailable people are never counted as away (a phone that lost signal has not left; docs/arrival.md).
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { initials } from '@/features/live/domain/live.utils';
import type { Resolution } from '@/features/presence/domain/presence.utils';

export type Place = 'home' | 'away' | 'zone' | 'unknown';

export type PresencePerson = {
  entity: string;
  name: string;
  letter: string;
  place: Place;
  /** what to say: "Home", "Away", or the zone's name ("Work") */
  label: string;
  /** when the state last changed (epoch ms), when Home Assistant says */
  since?: number;
  /** the phone's position, when the person has one */
  gps?: { latitude: number; longitude: number; accuracy?: number };
};

const GONE: Record<string, true> = { unknown: true, unavailable: true, '': true };
const isGoneState = (s: string) => Object.hasOwn(GONE, s);

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** A zone's state text as a name: "work" and "Work_place" -> "Work", "Work place". */
const zoneName = (s: string) => cap(s.replace(/[_-]+/g, ' ').trim());

/** Where a state puts somebody. */
export function placeOf(state: string): { place: Place; label: string } {
  if (isGoneState(state)) return { place: 'unknown', label: 'Unknown' };
  if (state === 'home') return { place: 'home', label: 'Home' };
  if (state === 'not_home') return { place: 'away', label: 'Away' };
  return { place: 'zone', label: zoneName(state) };
}

const stamp = (iso: string | undefined): number | undefined => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function gpsOf(st: HAState): PresencePerson['gps'] {
  const { latitude, longitude, gps_accuracy } = st.attributes;
  if (
    !finite(latitude) ||
    !finite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  )
    return undefined;
  return { latitude, longitude, ...(finite(gps_accuracy) ? { accuracy: gps_accuracy } : {}) };
}

/** The listed people with where they are, in the order given. A listed entity Home Assistant does not know is shown as unknown (it is the card's pick, not ours to drop). */
export function presenceNow(
  states: Readonly<Record<string, HAState>>,
  ids: readonly string[],
  prefLetter: (entity: string, name: string) => string = (_e, n) => initials(n),
): PresencePerson[] {
  return ids.map((entity) => {
    const st = states[entity];
    const name =
      st?.attributes.friendly_name ?? entity.slice(entity.indexOf('.') + 1).replace(/_/g, ' ');
    const { place, label } = placeOf(st?.state ?? 'unknown');
    return {
      entity,
      name,
      letter: prefLetter(entity, name),
      place,
      label,
      since: stamp(st?.last_changed),
      ...(st ? { gps: gpsOf(st) } : {}),
    };
  });
}

export type Headcount = { home: number; away: number; unknown: number; total: number };

export function headcount(people: readonly PresencePerson[]): Headcount {
  const home = people.filter((p) => p.place === 'home').length;
  const unknown = people.filter((p) => p.place === 'unknown').length;
  return { home, unknown, away: people.length - home - unknown, total: people.length };
}

/** One sentence for the top of the card and for a screen reader. */
export function headline(c: Headcount): string {
  if (!c.total) return 'Nobody to show';
  const tail = c.unknown ? ` (${c.unknown} unknown)` : '';
  if (c.home === c.total) return c.total === 1 ? `Home${tail}` : `Everyone is home${tail}`;
  if (!c.home) return c.unknown === c.total ? 'Nobody can be located' : `Nobody home${tail}`;
  return `${c.home} of ${c.total} home${tail}`;
}

// ---- rooms -----------------------------------------------------------------------------------------------------------------

export type RoomGroup = { id: string; name: string; people: PresencePerson[] };
export type Grouped = {
  rooms: RoomGroup[];
  /** at home, no room known */ somewhere: PresencePerson[];
  away: PresencePerson[];
  unknown: PresencePerson[];
};

/** The people split by where they are: a room each (from the 3D home's resolver, in the order the rooms first appear), home without a known room, away or in a zone, unknown. */
export function groupByRoom(
  people: readonly PresencePerson[],
  where: readonly Pick<Resolution, 'entity' | 'roomId' | 'roomName'>[],
): Grouped {
  const out: Grouped = { rooms: [], somewhere: [], away: [], unknown: [] };
  for (const p of people) {
    if (p.place === 'unknown') out.unknown.push(p);
    else if (p.place !== 'home') out.away.push(p);
    else {
      const w = where.find((r) => r.entity === p.entity);
      if (!w?.roomId) out.somewhere.push(p);
      else {
        let g = out.rooms.find((r) => r.id === w.roomId);
        if (!g) out.rooms.push((g = { id: w.roomId, name: w.roomName ?? w.roomId, people: [] }));
        g.people.push(p);
      }
    }
  }
  return out;
}

// ---- words for time --------------------------------------------------------------------------------------------------------

const MIN = 60_000;

/** "5 min", "2 h 10 min", "3 days": how long, for "Home for ...". */
export function durationWords(ms: number): string {
  const m = Math.max(0, Math.floor(ms / MIN));
  if (m < 1) return 'under a minute';
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
  const d = Math.floor(m / 1440);
  return d === 1 ? '1 day' : `${d} days`;
}

/** "just now", "12 min ago", "2 h ago", "yesterday", "3 days ago". */
export function agoWords(at: number, now: number): string {
  const m = Math.floor((now - at) / MIN);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  const d = Math.floor(m / 1440);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** "Home for 2 h", "Away for 3 days", "At Work for 40 min"; empty when Home Assistant did not say since when. */
export function sinceWords(
  p: Pick<PresencePerson, 'place' | 'label' | 'since'>,
  now: number,
): string {
  if (p.since === undefined || p.place === 'unknown') return '';
  const how = p.place === 'zone' ? `At ${p.label}` : p.label;
  return `${how} for ${durationWords(now - p.since)}`;
}

// ---- the 24 hour timeline --------------------------------------------------------------------------------------------------

export type Change = { t: number; s: string };
export type Segment = { start: number; end: number; place: Place; label: string };

/** Contiguous segments that cover [from, to] from a person's state changes. Time before the first known state is "unknown"; the last state holds until `to`; neighbours that say the same thing merge. */
export function homeSegments(changes: readonly Change[], from: number, to: number): Segment[] {
  if (!(to > from)) return [];
  const sorted = [...changes].filter((c) => Number.isFinite(c.t)).sort((a, b) => a.t - b.t);
  const out: Segment[] = [];
  const push = (start: number, end: number, state: string | null) => {
    const a = Math.max(start, from);
    const b = Math.min(end, to);
    if (b <= a) return;
    const { place, label } =
      state === null ? { place: 'unknown' as const, label: 'No data' } : placeOf(state);
    const last = out.at(-1);
    if (last && last.place === place && last.label === label) last.end = b;
    else out.push({ start: a, end: b, place, label });
  };
  let cursor = from;
  let state: string | null = null;
  for (const c of sorted) {
    if (c.t > cursor) push(cursor, c.t, state);
    cursor = Math.max(cursor, c.t);
    state = c.s;
  }
  push(cursor, to, state);
  return out;
}

/** Segments as fractions of the width, for drawing: x and w in 0..1. */
export const segmentBars = (
  segments: readonly Segment[],
  from: number,
  to: number,
): (Segment & { x: number; w: number })[] =>
  segments.map((s) => ({
    ...s,
    x: (s.start - from) / (to - from),
    w: (s.end - s.start) / (to - from),
  }));

/** Minutes at home in the window (a zone or away is not home). */
export const homeMinutes = (segments: readonly Segment[]): number =>
  Math.round(
    segments.filter((s) => s.place === 'home').reduce((n, s) => n + (s.end - s.start), 0) / MIN,
  );

const HOUR_MS = 60 * MIN;

/** Axis ticks at local hours that are multiples of `everyH`, with their fraction of the width. */
export function hourTicks(from: number, to: number, everyH = 6): { x: number; label: string }[] {
  const out: { x: number; label: string }[] = [];
  const d = new Date(from);
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  for (let t = d.getTime(); t < to; t += HOUR_MS) {
    const h = new Date(t).getHours();
    if (h % everyH === 0)
      out.push({ x: (t - from) / (to - from), label: String(h).padStart(2, '0') });
  }
  return out;
}

/** The screen-reader sentence for one person's timeline: "Anna: home 14 h of the last 24 h, now home." */
export function timelineSummary(name: string, segments: readonly Segment[], hours: number): string {
  if (!segments.length || segments.every((s) => s.place === 'unknown'))
    return `${name}: no history for the last ${hours} hours.`;
  const mins = homeMinutes(segments);
  const now = segments.at(-1);
  return `${name}: home ${durationWords(mins * MIN)} of the last ${hours} hours, now ${now ? now.label.toLowerCase() : 'unknown'}.`;
}

// ---- arrivals and departures -----------------------------------------------------------------------------------------------

export type PresenceEvent = {
  entity: string;
  name: string;
  at: number;
  kind: 'arrived' | 'left' | 'zone-in' | 'zone-out';
  /** the zone for zone-in / zone-out */ zone?: string;
  text: string;
};

const key = (place: Place, label: string) => (place === 'zone' ? `zone:${label}` : place);

/** What changed, newest first. Unknown and unavailable are skipped (not a departure); the state at the start of the window is the baseline, not an event. */
export function presenceEvents(
  histories: Readonly<Record<string, readonly Change[]>>,
  names: Readonly<Record<string, string>>,
  limit = 6,
): PresenceEvent[] {
  const out: PresenceEvent[] = [];
  for (const [entity, changes] of Object.entries(histories)) {
    const name = names[entity] ?? entity;
    let prev: { place: Place; label: string } | null = null;
    for (const c of [...changes].sort((a, b) => a.t - b.t)) {
      if (isGoneState(c.s)) continue;
      const now = placeOf(c.s);
      if (prev && key(prev.place, prev.label) !== key(now.place, now.label)) {
        const ev = transition(entity, name, c.t, prev, now);
        if (ev) out.push(ev);
      }
      prev = now;
    }
  }
  return out.sort((a, b) => b.at - a.at).slice(0, limit);
}

type Where = { place: Place; label: string };
function transition(
  entity: string,
  name: string,
  at: number,
  from: Where,
  to: Where,
): PresenceEvent | null {
  if (to.place === 'home')
    return { entity, name, at, kind: 'arrived', text: `${name} arrived home` };
  if (to.place === 'zone')
    return {
      entity,
      name,
      at,
      kind: 'zone-in',
      zone: to.label,
      text: `${name} arrived at ${to.label}`,
    };
  if (from.place === 'home') return { entity, name, at, kind: 'left', text: `${name} left home` };
  if (from.place === 'zone')
    return {
      entity,
      name,
      at,
      kind: 'zone-out',
      zone: from.label,
      text: `${name} left ${from.label}`,
    };
  return null;
}

// ---- GPS ---------------------------------------------------------------------------------------------------------------------

/** How sure the position is: 3 within 30 m, 2 within 100 m, 1 worse, 0 unknown. Drives the ring around an avatar. */
export function gpsLevel(accuracy: number | undefined): 0 | 1 | 2 | 3 {
  if (accuracy === undefined || !(accuracy >= 0)) return 0;
  return accuracy <= 30 ? 3 : accuracy <= 100 ? 2 : 1;
}
