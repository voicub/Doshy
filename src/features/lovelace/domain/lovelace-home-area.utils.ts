import type { HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';
import {
  attrText,
  domainOf,
  isGone,
  isOn,
  numberOf,
} from '@/features/lovelace/domain/lovelace-entity.utils';

// Finding what is in a Home Assistant area from the registries the frontend gives the cards (`hass.entities`, `hass.devices`, `hass.areas`), sorting those entities into what a room
// card shows, and the mood of a room. Pure; missing registries just give empty answers.

export type AreaRegistries = {
  states: HassStates;
  entities?: Record<
    string,
    { entity_id: string; area_id?: string | null; device_id?: string | null }
  >;
  devices?: Record<string, { area_id?: string | null }>;
  areas?: Record<string, { area_id: string; name: string }>;
};

const slug = (s: string): string =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/** The area an `area:` setting names: by its id, else by its name (case and punctuation do not matter). */
export function findArea(
  reg: Pick<AreaRegistries, 'areas'>,
  ref: string | undefined,
): { area_id: string; name: string } | undefined {
  if (!ref?.trim() || !reg.areas) return undefined;
  const list = Object.values(reg.areas);
  const key = slug(ref);
  return (
    list.find((a) => a.area_id === ref.trim()) ??
    list.find((a) => slug(a.area_id) === key) ??
    list.find((a) => slug(a.name) === key)
  );
}

/** Every entity of an area, sorted: those placed in it directly, and those of a device placed in it that have no area of their own. */
export function areaEntityIds(reg: AreaRegistries, ref: string | undefined): string[] {
  const area = findArea(reg, ref);
  if (!area || !reg.entities) return [];
  const ids = Object.values(reg.entities)
    .filter((e) => {
      if (e.area_id) return e.area_id === area.area_id;
      return !!e.device_id && reg.devices?.[e.device_id]?.area_id === area.area_id;
    })
    .map((e) => e.entity_id)
    .filter((id) => reg.states[id]);
  return [...new Set(ids)].sort();
}

export type AreaGroups = {
  lights: string[];
  temperature: string[];
  humidity: string[];
  presence: string[];
  scenes: string[];
  climates: string[];
};

const PRESENCE_CLASSES = ['motion', 'occupancy', 'presence'];

/** The entities of a list sorted into what a room card uses. Sensors by device class; the rest are ignored. */
export function groupEntities(ids: readonly string[], states: HassStates): AreaGroups {
  const out: AreaGroups = {
    lights: [],
    temperature: [],
    humidity: [],
    presence: [],
    scenes: [],
    climates: [],
  };
  for (const id of ids) {
    const st = states[id];
    if (!st) continue;
    const domain = domainOf(id);
    const cls = attrText(st, 'device_class') ?? '';
    if (domain === 'light') out.lights.push(id);
    else if (domain === 'scene') out.scenes.push(id);
    else if (domain === 'climate') out.climates.push(id);
    else if (domain === 'sensor' && cls === 'temperature') out.temperature.push(id);
    else if (domain === 'sensor' && cls === 'humidity') out.humidity.push(id);
    else if (domain === 'binary_sensor' && PRESENCE_CLASSES.includes(cls)) out.presence.push(id);
  }
  return out;
}

/** The first of these entities that reports a number (so a dead sensor does not hide a live one). */
export function firstReading(
  ids: readonly string[],
  states: HassStates,
  attribute?: string,
): { id: string; value: number } | null {
  for (const id of ids) {
    const v = numberOf(states[id], attribute);
    if (v !== null) return { id, value: v };
  }
  return null;
}

export type Presence = 'occupied' | 'clear' | 'unknown';

/** Somebody is there when any sensor is on; clear when the ones that work are all off; unknown when none works. */
export function presenceOf(ids: readonly string[], states: HassStates): Presence {
  const live = ids.map((id) => states[id]).filter((s): s is HassEntity => !!s && !isGone(s));
  if (!live.length) return 'unknown';
  return live.some(isOn) ? 'occupied' : 'clear';
}

export type RoomMood = {
  kind: 'lit' | 'warm' | 'cool' | 'idle';
  rgb: [number, number, number];
  alpha: number;
};

export const MOOD_WARM_FROM_C = 26;
export const MOOD_COOL_BELOW_C = 17;
const WARM_RGB: [number, number, number] = [255, 138, 61];
const COOL_RGB: [number, number, number] = [74, 168, 255];
const IDLE: RoomMood = { kind: 'idle', rgb: [128, 128, 128], alpha: 0 };

/**
 * The tint of a room's background: the mixed colour of its lit lights, stronger the brighter they are (`lights`: colour and level 0..1 of each lit one); with none lit, orange
 * from `MOOD_WARM_FROM_C` and blue under `MOOD_COOL_BELOW_C` (degrees Celsius); else no tint.
 */
export function roomMood(
  lights: readonly { rgb: [number, number, number]; level: number }[],
  celsius: number | null,
): RoomMood {
  if (lights.length) {
    const n = lights.length;
    const mix = (i: 0 | 1 | 2): number => Math.round(lights.reduce((s, l) => s + l.rgb[i], 0) / n);
    const level = lights.reduce((s, l) => s + Math.min(1, Math.max(0, l.level)), 0) / n;
    return { kind: 'lit', rgb: [mix(0), mix(1), mix(2)], alpha: +(0.12 + 0.28 * level).toFixed(3) };
  }
  if (celsius === null || !Number.isFinite(celsius)) return IDLE;
  if (celsius >= MOOD_WARM_FROM_C) return { kind: 'warm', rgb: WARM_RGB, alpha: 0.14 };
  if (celsius < MOOD_COOL_BELOW_C) return { kind: 'cool', rgb: COOL_RGB, alpha: 0.14 };
  return IDLE;
}
