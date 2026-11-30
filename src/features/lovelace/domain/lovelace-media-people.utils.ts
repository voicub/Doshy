import { clamp, formatNumber } from '@/features/lovelace/domain/lovelace-format.utils';
import { entityRows } from '@/features/lovelace/domain/lovelace-entity.utils';
import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// The logic of the people card: the distance from home (haversine, in km or miles as Home Assistant is set up), where someone is (home, away, a named zone, driving, unknown),
// their battery, picture or initials, and how long they have been there. A person is read from the person entity and the device tracker behind it. Pure.

export type LatLon = { lat: number; lon: number };
const EARTH_KM = 6371.0088;
const KM_PER_MILE = 1.609344;
const FEET_PER_MILE = 5280;
const rad = (d: number): number => (d * Math.PI) / 180;

/** The great circle distance between two points on Earth, in km. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

const finite = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
      ? Number(v)
      : null;

/** The place an entity reports (`latitude` and `longitude` attributes), or null when missing or out of range. */
export function latLonOf(st: HassEntity | undefined): LatLon | null {
  const lat = finite(st?.attributes.latitude);
  const lon = finite(st?.attributes.longitude);
  if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

export type LengthUnit = 'km' | 'mi';
/** Home Assistant's `unit_system.length`: `mi` and `ft` mean miles, anything else kilometres. */
export const lengthUnitOf = (raw: unknown): LengthUnit =>
  typeof raw === 'string' && /^(mi|ft|yd)/i.test(raw.trim()) ? 'mi' : 'km';

/** `850 m`, `3.4 km`, `12 km`; in miles `300 ft`, `0.4 mi`, `12 mi`. Short distances are rounded to 10. */
export function distanceText(km: number, unit: LengthUnit, locale?: string): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (unit === 'km') {
    if (km < 1) return `${Math.round((km * 1000) / 10) * 10} m`;
    return `${formatNumber(km, km >= 10 ? 0 : 1, locale)} km`;
  }
  const mi = km / KM_PER_MILE;
  if (mi < 0.1) return `${Math.round((mi * FEET_PER_MILE) / 10) * 10} ft`;
  return `${formatNumber(mi, mi >= 10 ? 0 : 1, locale)} mi`;
}

export type RingKind = 'home' | 'away' | 'zone' | 'driving' | 'unknown';
export const RING_COLORS: Record<RingKind, string> = {
  home: '#3ddc84',
  away: '#8e9aaf',
  zone: '#a78bfa',
  driving: '#ffb020',
  unknown: '#6b7280',
};

const DRIVING_ACTIVITY = ['automotive', 'driving', 'in_vehicle', 'in vehicle', 'vehicle'];
/** The speed (m/s) from which someone who is away counts as driving: about 14 km/h, above running and cycling. */
export const DRIVING_SPEED = 4;

/** Driving: the activity says so, or the tracker reports a speed above walking while the person is away. */
export function isDriving(attrs: Record<string, unknown>, away: boolean): boolean {
  const act = typeof attrs.activity === 'string' ? attrs.activity.toLowerCase() : '';
  if (DRIVING_ACTIVITY.includes(act)) return true;
  const speed = finite(attrs.speed);
  return away && speed !== null && speed >= DRIVING_SPEED;
}

export function ringKind(state: string, driving: boolean): RingKind {
  if (state === 'unknown' || state === 'unavailable' || state === '') return 'unknown';
  if (driving && state !== 'home') return 'driving';
  if (state === 'home') return 'home';
  return state === 'not_home' ? 'away' : 'zone';
}

/** Up to two capitals: `Sara Ionescu` is `SI`, `elena` is `E`; `?` for no name. */
export function initialsOf(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '?';
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0][0]).toUpperCase();
}

const MIN = 60_000;
/** `just now`, `5 min`, `3 h`, `2 d`: how long ago, for "Home since 3 h". */
export function agoText(ms: number): string {
  if (!Number.isFinite(ms) || ms < MIN) return 'just now';
  const m = Math.floor(ms / MIN);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

export type Battery = { pct: number; charging: boolean };
export function batteryOf(raw: unknown, charging: unknown): Battery | null {
  const v = finite(raw);
  return v === null
    ? null
    : { pct: Math.round(clamp(v, 0, 100)), charging: charging === true || charging === 'on' };
}
/** Red under 20 percent, amber under 40, else green. */
export const batteryColor = (pct: number): string =>
  pct < 20 ? '#ff5d5d' : pct < 40 ? '#ffb020' : '#3ddc84';

/** What one person row of the config may set (`people:` in the card config). */
export type PersonOverride = {
  entity: string;
  name?: string;
  picture?: string;
  color?: string;
  battery_entity?: string;
  tracker_entity?: string;
  hide_battery?: boolean;
  hide_distance?: boolean;
  hide_zone?: boolean;
};

/** The rows the card shows: `entities` (ids or `{ entity }` rows) first, then `people` rows; a person named twice keeps one row with the later options. */
export function personRows(entities: unknown, people: unknown): PersonOverride[] {
  const rows = new Map<string, PersonOverride>();
  for (const row of [
    ...entityRows<PersonOverride>(entities),
    ...entityRows<PersonOverride>(people),
  ])
    rows.set(row.entity, { ...rows.get(row.entity), ...row });
  return [...rows.values()];
}

export type Person = {
  id: string;
  name: string;
  state: string;
  kind: RingKind;
  zone: string;
  picture: string | null;
  battery: Battery | null;
  /** km from home, null when either place is unknown or the person is home */ km: number | null;
  /** ms since the state changed, null when unknown */ since: number | null;
  override: PersonOverride;
};

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const firstText = (v: unknown): string => (Array.isArray(v) ? text(v[0]) : '');

/** Where "home" is: the home zone entity, else the coordinates of Home Assistant's own configuration. */
export function homeOf(states: HassStates, zoneId = 'zone.home', config?: unknown): LatLon | null {
  const z = latLonOf(states[zoneId]);
  if (z) return z;
  if (
    typeof config !== 'object' ||
    config === null ||
    !('latitude' in config) ||
    !('longitude' in config)
  )
    return null;
  const lat = finite(config.latitude);
  const lon = finite(config.longitude);
  return lat === null || lon === null ? null : { lat, lon };
}

/** One person read from their entity and its tracker (`source`, else the first of `device_trackers`, else the override). */
export function readPerson(
  states: HassStates,
  row: PersonOverride,
  home: LatLon | null,
  now: number,
  zoneId = 'zone.home',
): Person {
  const st = states[row.entity];
  const a = st?.attributes ?? {};
  const trackerId = row.tracker_entity || text(a.source) || firstText(a.device_trackers);
  const tracker = trackerId ? states[trackerId] : undefined;
  const state = st?.state ?? 'unavailable';
  const merged = { ...(tracker?.attributes ?? {}), ...a };
  const driving = isDriving(tracker ? { ...a, ...tracker.attributes } : a, state !== 'home');
  const kind = ringKind(state, driving);
  const batteryState = row.battery_entity ? states[row.battery_entity] : undefined;
  const battery = batteryOf(
    batteryState
      ? batteryState.state
      : (a.battery_level ?? tracker?.attributes.battery_level ?? tracker?.attributes.battery),
    tracker?.attributes.battery_charging ?? tracker?.attributes.charging,
  );
  const where = latLonOf(st) ?? latLonOf(tracker);
  const homeName = text(states[zoneId]?.attributes.friendly_name) || 'Home';
  const zone =
    state === 'home'
      ? homeName
      : state === 'not_home'
        ? 'Away'
        : kind === 'unknown'
          ? 'Unknown'
          : state;
  const changed = st?.last_changed ? Date.parse(st.last_changed) : NaN;
  const picture = merged.entity_picture;
  return {
    id: row.entity,
    name:
      row.name ??
      (text(a.friendly_name) || row.entity.replace(/^[^.]*\./, '').replaceAll('_', ' ')),
    state,
    kind,
    zone,
    picture: row.picture ?? (typeof picture === 'string' && picture ? picture : null),
    battery,
    km: home && where && state !== 'home' ? haversineKm(home, where) : null,
    since: Number.isFinite(changed) ? Math.max(0, now - changed) : null,
    override: row,
  };
}

/** `config` keeps the order, `home_first` puts people at home first (then the rest in order), `name` sorts alphabetically. */
export function sortPeople(people: readonly Person[], mode: unknown): Person[] {
  const list = [...people];
  if (mode === 'name') return list.sort((a, b) => a.name.localeCompare(b.name));
  if (mode === 'home_first')
    return list.sort((a, b) => Number(b.kind === 'home') - Number(a.kind === 'home'));
  return list;
}

/** `2 home, 1 away`: how many people are where (kinds with nobody are left out; driving counts as away). */
export function summaryText(people: readonly Person[]): string {
  const n = (f: (p: Person) => boolean) => people.filter(f).length;
  const parts: [number, string][] = [
    [n((p) => p.kind === 'home'), 'home'],
    [n((p) => p.kind === 'away' || p.kind === 'driving'), 'away'],
    [n((p) => p.kind === 'zone'), 'in a zone'],
    [n((p) => p.kind === 'unknown'), 'unknown'],
  ];
  return parts
    .filter(([c]) => c > 0)
    .map(([c, w]) => `${c} ${w}`)
    .join(', ');
}
