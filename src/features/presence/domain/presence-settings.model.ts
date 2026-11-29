// What the owner chose about the people in the home (who shows up, colour, letter, room source): the stored shape, its sanitiser and the defaults.
import { isRecord } from '@/core/utils/guards.utils';
import { initials } from '@/features/live/domain/live.utils';

export const WHERE = ['auto', 'fixed', 'hidden'] as const;
/** Where a person is drawn: from the sensors (auto), always in one room (fixed) or nowhere (hidden). */
export type Where = (typeof WHERE)[number];

/** Avatar colours, all readable on the dark HUD and on a pale floor. */
export const PALETTE = [
  '#5ad7ff',
  '#ff9a62',
  '#7be08a',
  '#ffd25a',
  '#c792ff',
  '#ff7ab8',
  '#6f9bff',
  '#e9eef2',
] as const;

export type PersonPrefs = {
  /** Draw this person in the home. */
  enabled: boolean;
  where: Where;
  /** Fixed room, by NAME: plans differ, ids do not carry over. */
  room?: string;
  /** Auto: use this entity instead of looking for `sensor.<name>_room` and friends. */
  sensor?: string;
  color?: string;
  /** One or two characters shown on the avatar. */
  letter?: string;
};

export type PresenceSettings = {
  /** The master switch: people in the home, on or off. */
  show: boolean;
  /** Only the people the owner changed; everyone else has the defaults. */
  people: Record<string, PersonPrefs>;
  /** `device_tracker.*` entities the owner added next to the `person.*` ones. */
  trackers: string[];
};

export const DEFAULT_PREFS: PersonPrefs = { enabled: true, where: 'auto' };
export const defaultSettings = (): PresenceSettings => ({ show: true, people: {}, trackers: [] });

const ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const MAX_PEOPLE = 40;
const MAX_ROOM_NAME = 80;

function parsePrefs(raw: unknown): PersonPrefs {
  const r = isRecord(raw) ? raw : {};
  const p: PersonPrefs = {
    enabled: r.enabled !== false,
    where: WHERE.find((w) => w === r.where) ?? 'auto',
  };
  if (typeof r.room === 'string' && r.room.trim()) p.room = r.room.trim().slice(0, MAX_ROOM_NAME);
  if (typeof r.sensor === 'string' && ID.test(r.sensor)) p.sensor = r.sensor;
  const color = PALETTE.find((c) => c === r.color);
  if (color) p.color = color;
  const letter =
    typeof r.letter === 'string' ? Array.from(r.letter.trim()).slice(0, 2).join('') : '';
  if (letter) p.letter = letter;
  return p;
}

/** Stored settings of any version or shape: every valid field is kept, the rest gets its default. */
export function parseSettings(raw: unknown): PresenceSettings {
  const r = isRecord(raw) ? raw : {};
  const people: Record<string, PersonPrefs> = {};
  if (isRecord(r.people))
    for (const [id, v] of Object.entries(r.people).slice(0, MAX_PEOPLE))
      if (/^(person|device_tracker)\./.test(id) && ID.test(id)) people[id] = parsePrefs(v);
  const trackers = Array.isArray(r.trackers)
    ? r.trackers.filter(
        (t): t is string => typeof t === 'string' && ID.test(t) && t.startsWith('device_tracker.'),
      )
    : [];
  return { show: r.show !== false, people, trackers: [...new Set(trackers)].slice(0, MAX_PEOPLE) };
}

export const prefsOf = (s: Pick<PresenceSettings, 'people'>, entity: string): PersonPrefs =>
  s.people[entity] ?? DEFAULT_PREFS;

/** 32-bit FNV-1a with a murmur finaliser (texts that differ in one character must land far apart): a stable pseudo-random number from text (default colour, standing spot). */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export const colorOf = (entity: string, prefs: PersonPrefs): string =>
  prefs.color ?? PALETTE[hash32(entity) % PALETTE.length];
export const letterOf = (name: string, prefs: PersonPrefs): string =>
  prefs.letter ?? initials(name);
