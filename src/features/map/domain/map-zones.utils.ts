// Home Assistant zones and persons for the Map: row shapes, the one set of validation rules (server AND client use it), and the exact WebSocket commands.
// Pure: the gateways (src/features/map/data/zones.gateway.ts, persons.gateway.ts) do the I/O.
import { isRecord } from '@/core/utils/guards.utils';

export type ZoneRow = {
  entityId: string;
  zoneId: string | null;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
  passive: boolean;
  icon: string;
  editable: boolean;
};
export type PersonRow = {
  entityId: string;
  personId: string | null;
  name: string;
  deviceTrackers: string[];
  editable: boolean;
};
export type TrackerRow = { entityId: string; name: string };
export type ZonesReply = { zones: ZoneRow[]; editError?: string };
export type PersonsReply = { persons: PersonRow[]; trackers: TrackerRow[]; editError?: string };

export type ZoneFields = {
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
  passive: boolean;
  icon: string;
};
/** What a client may ask for. `update` carries only the changed fields. */
export type ZoneCreate = ZoneFields;
export type ZoneUpdate = { zoneId: string } & Partial<ZoneFields>;
export type PersonCreate = { name: string; deviceTrackers: string[] };
export type PersonUpdate = { personId: string } & Partial<PersonCreate>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

export const NAME_MAX = 64;
export const RADIUS_MIN = 1;
export const RADIUS_MAX = 100_000;
export const DEFAULT_ZONE_RADIUS = 100;
export const ZONE_ID = /^[a-z0-9_]{1,64}$/;
export const PERSON_ID = ZONE_ID;
export const TRACKER_ID = /^device_tracker\.[a-z0-9_]{1,64}$/;
export const ICON = /^mdi:[a-z0-9-]{1,60}$/;
const MAX_TRACKERS = 50;

/** The only commands the server ever sends for the Map. Anything else is refused before it leaves. */
export const ZONE_COMMANDS = ['zone/list', 'zone/create', 'zone/update', 'zone/delete'] as const;
export const PERSON_COMMANDS = [
  'person/list',
  'person/create',
  'person/update',
  'person/delete',
] as const;
export const MAP_COMMANDS: readonly string[] = [...ZONE_COMMANDS, ...PERSON_COMMANDS];

const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });
const num = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

type Field<T> = { ok: true; value: T } | { ok: false; error: string };
const fName = (v: unknown): Field<string> => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.length >= 1 && s.length <= NAME_MAX
    ? { ok: true, value: s }
    : bad(`The name needs 1 to ${NAME_MAX} characters.`);
};
const fLat = (v: unknown): Field<number> =>
  num(v, -90, 90) ? { ok: true, value: v } : bad('Latitude must be a number from -90 to 90.');
const fLon = (v: unknown): Field<number> =>
  num(v, -180, 180) ? { ok: true, value: v } : bad('Longitude must be a number from -180 to 180.');
const fRadius = (v: unknown): Field<number> =>
  num(v, RADIUS_MIN, RADIUS_MAX)
    ? { ok: true, value: v }
    : bad(`The radius must be from ${RADIUS_MIN} to ${RADIUS_MAX.toLocaleString('en-US')} metres.`);
const fPassive = (v: unknown): Field<boolean> =>
  typeof v === 'boolean' ? { ok: true, value: v } : bad('Passive must be on or off.');
const fIcon = (v: unknown): Field<string> =>
  typeof v === 'string' && (v === '' || ICON.test(v))
    ? { ok: true, value: v }
    : bad('The icon must look like mdi:home, or be left empty.');
const fId =
  (re: RegExp, what: string) =>
  (v: unknown): Field<string> =>
    typeof v === 'string' && re.test(v)
      ? { ok: true, value: v }
      : bad(`That ${what} is not valid.`);
const fZoneId = fId(ZONE_ID, 'zone');
const fPersonId = fId(PERSON_ID, 'person');

/** `known` = the device_tracker entities that exist; omit it to check the shape only (the client, which has the list, passes it too). */
const fTrackers =
  (known?: ReadonlySet<string>) =>
  (v: unknown): Field<string[]> => {
    if (!Array.isArray(v) || v.length > MAX_TRACKERS)
      return bad('Choose up to 50 device trackers.');
    const out: string[] = [];
    for (const t of v) {
      if (typeof t !== 'string' || !TRACKER_ID.test(t))
        return bad('One of the device trackers is not valid.');
      if (known && !known.has(t)) return bad(`Home Assistant has no device tracker called ${t}.`);
      if (!out.includes(t)) out.push(t);
    }
    return { ok: true, value: out };
  };

/** Runs `check` on each key of `body` that is present (or all of them when `required`), collecting the values. */
function collect(
  body: Record<string, unknown>,
  checks: Record<string, (v: unknown) => Field<unknown>>,
  required: boolean,
): Parsed<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const [k, check] of Object.entries(checks)) {
    // On create only passive, icon and deviceTrackers may be left out (defaults below); on update every field is optional.
    if (
      body[k] === undefined &&
      (!required || k === 'passive' || k === 'icon' || k === 'deviceTrackers')
    )
      continue;
    const r = check(body[k]);
    if (!r.ok) return r;
    out[k] = r.value;
  }
  return { ok: true, value: out };
}

/** A create (`mode "create"`: name, latitude, longitude, radius needed) or an update (`zoneId` needed, the rest optional but at least one) from a request body. */
export function parseZoneInput(body: unknown, mode: 'create'): Parsed<ZoneCreate>;
export function parseZoneInput(body: unknown, mode: 'update'): Parsed<ZoneUpdate>;
export function parseZoneInput(
  body: unknown,
  mode: 'create' | 'update',
): Parsed<ZoneCreate | ZoneUpdate> {
  if (!isRecord(body)) return bad('Send a JSON object.');
  const fields = collect(
    body,
    {
      name: fName,
      latitude: fLat,
      longitude: fLon,
      radius: fRadius,
      passive: fPassive,
      icon: fIcon,
    },
    mode === 'create',
  );
  if (!fields.ok) return fields;
  if (mode === 'create')
    return { ok: true, value: { passive: false, icon: '', ...fields.value } as ZoneCreate };
  const id = fZoneId(body.zoneId);
  if (!id.ok) return id;
  if (Object.keys(fields.value).length === 0) return bad('Nothing to change.');
  return { ok: true, value: { zoneId: id.value, ...fields.value } as ZoneUpdate };
}

export function parsePersonInput(
  body: unknown,
  mode: 'create',
  known?: ReadonlySet<string>,
): Parsed<PersonCreate>;
export function parsePersonInput(
  body: unknown,
  mode: 'update',
  known?: ReadonlySet<string>,
): Parsed<PersonUpdate>;
export function parsePersonInput(
  body: unknown,
  mode: 'create' | 'update',
  known?: ReadonlySet<string>,
): Parsed<PersonCreate | PersonUpdate> {
  if (!isRecord(body)) return bad('Send a JSON object.');
  const fields = collect(
    body,
    { name: fName, deviceTrackers: fTrackers(known) },
    mode === 'create',
  );
  if (!fields.ok) return fields;
  if (mode === 'create')
    return { ok: true, value: { deviceTrackers: [], ...fields.value } as unknown as PersonCreate };
  const id = fPersonId(body.personId);
  if (!id.ok) return id;
  if (Object.keys(fields.value).length === 0) return bad('Nothing to change.');
  return { ok: true, value: { personId: id.value, ...fields.value } as PersonUpdate };
}

/** Deleting needs the id AND an explicit `confirm: true`. */
export function parseDelete(body: unknown, kind: 'zone' | 'person'): Parsed<string> {
  if (!isRecord(body)) return bad('Send a JSON object.');
  const id = (kind === 'zone' ? fZoneId : fPersonId)(body[kind === 'zone' ? 'zoneId' : 'personId']);
  if (!id.ok) return id;
  return body.confirm === true ? id : bad('Deleting needs an explicit confirmation.');
}

// The WebSocket commands. Only these builders produce them; `user_id` and `picture` are never included, so Home Assistant keeps what it has.
export const zoneListCommand = () => ({ type: 'zone/list' });
export const zoneCreateCommand = (v: ZoneCreate) => ({
  type: 'zone/create',
  name: v.name,
  latitude: v.latitude,
  longitude: v.longitude,
  radius: v.radius,
  passive: v.passive,
  ...(v.icon ? { icon: v.icon } : {}),
});
export const zoneUpdateCommand = (v: ZoneUpdate) => {
  const { zoneId, icon, ...rest } = v;
  return { type: 'zone/update', zone_id: zoneId, ...rest, ...(icon ? { icon } : {}) }; // ponytail: HA's icon validator refuses "", so an update cannot clear an icon
};
export const zoneDeleteCommand = (zoneId: string) => ({ type: 'zone/delete', zone_id: zoneId });
export const personListCommand = () => ({ type: 'person/list' });
export const personCreateCommand = (v: PersonCreate) => ({
  type: 'person/create',
  name: v.name,
  device_trackers: v.deviceTrackers,
});
export const personUpdateCommand = (v: PersonUpdate) => ({
  type: 'person/update',
  person_id: v.personId,
  ...(v.name !== undefined ? { name: v.name } : {}),
  ...(v.deviceTrackers !== undefined ? { device_trackers: v.deviceTrackers } : {}),
});
export const personDeleteCommand = (personId: string) => ({
  type: 'person/delete',
  person_id: personId,
});

// Rows: what the Map draws, from the live states plus (when the token is an admin's) the editable storage lists.
export type HaState = { entity_id?: unknown; state?: unknown; attributes?: unknown };
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const attrs = (s: HaState): Record<string, unknown> => (isRecord(s.attributes) ? s.attributes : {});
const nameOf = (s: HaState, id: string) => str(attrs(s).friendly_name).trim() || id;

/** Storage zones are keyed by id; a state is matched to one by its `id` attribute, else by identical name and place. */
export function buildZoneRows(
  states: readonly HaState[],
  storage: readonly unknown[] | null,
): ZoneRow[] {
  const stored = new Map<string, ZoneFields>();
  for (const z of storage ?? []) {
    if (!isRecord(z) || typeof z.id !== 'string') continue;
    const radius = z.radius,
      lat = z.latitude,
      lon = z.longitude;
    if (typeof radius !== 'number' || typeof lat !== 'number' || typeof lon !== 'number') continue;
    stored.set(z.id, {
      name: str(z.name),
      latitude: lat,
      longitude: lon,
      radius,
      passive: z.passive === true,
      icon: str(z.icon),
    });
  }
  const used = new Set<string>();
  const rows: ZoneRow[] = [];
  for (const s of states) {
    const entityId = str(s.entity_id);
    if (!entityId.startsWith('zone.')) continue;
    const a = attrs(s);
    const { latitude: lat, longitude: lon, radius } = a;
    if (typeof lat !== 'number' || typeof lon !== 'number' || typeof radius !== 'number') continue;
    const name = nameOf(s, entityId);
    let zoneId: string | null = typeof a.id === 'string' && stored.has(a.id) ? a.id : null;
    if (!zoneId)
      for (const [id, z] of stored)
        if (
          !used.has(id) &&
          z.name === name &&
          z.latitude === lat &&
          z.longitude === lon &&
          z.radius === radius
        )
          zoneId = id;
    if (zoneId) used.add(zoneId);
    // Storage is what Home Assistant will use next, so it wins over a state that has not caught up with an edit yet.
    const fields: ZoneFields = (zoneId && stored.get(zoneId)) || {
      name,
      latitude: lat,
      longitude: lon,
      radius,
      passive: a.passive === true,
      icon: str(a.icon),
    };
    rows.push({
      ...fields,
      entityId,
      zoneId,
      editable: zoneId !== null && entityId !== 'zone.home',
    });
  }
  // A zone made a moment ago may not have its entity yet: still show it.
  for (const [id, z] of stored)
    if (!used.has(id)) rows.push({ ...z, entityId: `zone.${id}`, zoneId: id, editable: true });
  return rows;
}

export function buildPersonRows(
  states: readonly HaState[],
  storage: readonly unknown[] | null,
): PersonRow[] {
  const stored = new Map<string, { name: string; deviceTrackers: string[] }>();
  for (const p of storage ?? []) {
    if (!isRecord(p) || typeof p.id !== 'string') continue;
    stored.set(p.id, { name: str(p.name), deviceTrackers: strings(p.device_trackers) });
  }
  const used = new Set<string>();
  const rows: PersonRow[] = [];
  for (const s of states) {
    const entityId = str(s.entity_id);
    if (!entityId.startsWith('person.')) continue;
    const a = attrs(s);
    const personId = typeof a.id === 'string' && stored.has(a.id) ? a.id : null;
    if (personId) used.add(personId);
    rows.push({
      entityId,
      personId,
      name: (personId && stored.get(personId)?.name) || nameOf(s, entityId),
      deviceTrackers: personId ? stored.get(personId)!.deviceTrackers : strings(a.device_trackers),
      editable: personId !== null,
    });
  }
  for (const [id, p] of stored)
    if (!used.has(id))
      rows.push({
        entityId: `person.${id}`,
        personId: id,
        name: p.name || id,
        deviceTrackers: p.deviceTrackers,
        editable: true,
      });
  return rows;
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

export function buildTrackers(states: readonly HaState[]): TrackerRow[] {
  const out: TrackerRow[] = [];
  for (const s of states) {
    const entityId = str(s.entity_id);
    if (TRACKER_ID.test(entityId)) out.push({ entityId, name: nameOf(s, entityId) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
