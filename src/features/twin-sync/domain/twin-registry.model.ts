// What the twin reads from Home Assistant's registries: floors, areas, devices and entities. The server builds it (src/features/twin-sync/data/twin-registry.gateway.ts)
// and the browser checks it again with `parseRegistry`: nothing from the network is trusted. Pure.
import { isRecord } from '@/core/utils/guards.utils';

export type HaFloor = { id: string; name: string; level: number | null };
export type HaRegArea = { id: string; name: string; floorId: string | null };
export type HaDevice = {
  id: string;
  name: string;
  areaId: string | null;
  manufacturer?: string;
  model?: string;
  disabled: boolean;
  /** The device this one hangs off (a guest's host node, a child of a hub); absent for a device of its own. */
  viaDeviceId?: string;
};
export type HaRegEntity = {
  id: string;
  deviceId: string | null;
  /** The entity's own area; absent means it follows its device. */
  areaId: string | null;
  platform?: string;
  name?: string;
  disabled: boolean;
  hidden: boolean;
  /** `config` and `diagnostic` entities are settings and health readings, never something to place on a plan. */
  category: 'config' | 'diagnostic' | null;
  deviceClass?: string;
};

/** `websocket` is the full registry (needs an admin token). `template` is what a normal token can read: floors, areas and which entity sits where; no devices, no disabled flags. */
export type HaRegistry = {
  source: 'websocket' | 'template';
  floors: HaFloor[];
  areas: HaRegArea[];
  devices: HaDevice[];
  entities: HaRegEntity[];
};

export const MAX_FLOORS = 50;
export const MAX_AREAS = 500;
export const MAX_DEVICES = 5000;
export const MAX_REG_ENTITIES = 10_000;

export const EMPTY_REGISTRY: HaRegistry = {
  source: 'template',
  floors: [],
  areas: [],
  devices: [],
  entities: [],
};

const text = (v: unknown, max = 120): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
const idText = (v: unknown): string | undefined => {
  const t = text(v, 160);
  return t && /^[A-Za-z0-9_.:-]+$/.test(t) ? t : undefined;
};
const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

function list<T>(
  raw: unknown,
  max: number,
  one: (r: Record<string, unknown>) => T | undefined,
): T[] {
  const out: T[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (out.length >= max) break;
    const v = isRecord(r) ? one(r) : undefined;
    if (v !== undefined) out.push(v);
  }
  return out;
}

const floorOf = (r: Record<string, unknown>): HaFloor | undefined => {
  const id = idText(r.floor_id ?? r.id);
  const name = text(r.name);
  if (!id || !name) return undefined;
  const level = typeof r.level === 'number' && Number.isFinite(r.level) ? r.level : null;
  return { id, name, level };
};

const areaOf = (r: Record<string, unknown>): HaRegArea | undefined => {
  const id = idText(r.area_id ?? r.id);
  if (!id) return undefined;
  return { id, name: text(r.name) ?? id, floorId: idText(r.floor_id ?? r.floorId) ?? null };
};

const deviceOf = (r: Record<string, unknown>): HaDevice | undefined => {
  const id = idText(r.id);
  if (!id) return undefined;
  const manufacturer = text(r.manufacturer, 60);
  const model = text(r.model, 80);
  const viaDeviceId = idText(r.via_device_id ?? r.viaDeviceId);
  return {
    id,
    name: text(r.name_by_user) ?? text(r.name) ?? id,
    areaId: idText(r.area_id ?? r.areaId) ?? null,
    ...(manufacturer ? { manufacturer } : {}),
    ...(model ? { model } : {}),
    ...(viaDeviceId ? { viaDeviceId } : {}),
    disabled: r.disabled === true || (typeof r.disabled_by === 'string' && r.disabled_by !== ''),
  };
};

const entityOf = (r: Record<string, unknown>): HaRegEntity | undefined => {
  const id = text(r.entity_id ?? r.id, 120);
  if (!id || !ENTITY_ID.test(id)) return undefined;
  const category = r.entity_category ?? r.category;
  const platform = text(r.platform, 60);
  const name = text(r.name, 120) ?? text(r.original_name, 120);
  const deviceClass = text(r.device_class ?? r.original_device_class ?? r.deviceClass, 40);
  return {
    id,
    deviceId: idText(r.device_id ?? r.deviceId) ?? null,
    areaId: idText(r.area_id ?? r.areaId) ?? null,
    ...(platform ? { platform } : {}),
    ...(name ? { name } : {}),
    disabled: r.disabled === true || (typeof r.disabled_by === 'string' && r.disabled_by !== ''),
    hidden: r.hidden === true || (typeof r.hidden_by === 'string' && r.hidden_by !== ''),
    category: category === 'config' || category === 'diagnostic' ? category : null,
    ...(deviceClass ? { deviceClass } : {}),
  };
};

/** The four registry lists Home Assistant's websocket API answers (`config/*_registry/list`), as a registry. */
export function registryFromWs(raw: {
  floors: unknown;
  areas: unknown;
  devices: unknown;
  entities: unknown;
}): HaRegistry {
  return {
    source: 'websocket',
    floors: list(raw.floors, MAX_FLOORS, floorOf),
    areas: list(raw.areas, MAX_AREAS, areaOf),
    devices: list(raw.devices, MAX_DEVICES, deviceOf),
    entities: list(raw.entities, MAX_REG_ENTITIES, entityOf),
  };
}

const LEVEL_WORDS: readonly (readonly [RegExp, number])[] = [
  [/basement|cellar|keller|untergeschoss|souterrain|\bug\b|lower ground/i, -1],
  [/ground|erdgeschoss|\beg\b|main floor|rez de chaussee|parter/i, 0],
  [/first|1st|\bog\b|obergeschoss|upper|etage 1|1\. ?(og|stock)/i, 1],
  [/second|2nd|\b2\. ?(og|stock)|etage 2/i, 2],
  [/third|3rd|etage 3/i, 3],
  [/attic|loft|dachgeschoss|\bdg\b|roof/i, 9],
];

/**
 * The template API does not give a floor's level number, so it is guessed from the name ("Basement" is below, "Ground floor" is 0, "First floor" is above, "Attic" is on top).
 * A name with no such word has no level, and the floors then stay in the order Home Assistant lists them.
 */
export const guessLevel = (name: string): number | null =>
  LEVEL_WORDS.find(([re]) => re.test(name))?.[1] ?? null;

/**
 * The fallback for a token that may not read the registries: the rows a template renders, one per area
 * `{ id, name, floor, entities: [...] }`, and the floors `{ id, name }`. Entities become registry rows that carry only their area.
 */
export function registryFromTemplate(raw: unknown): HaRegistry {
  const floors = isRecord(raw) ? raw.floors : undefined;
  const areas = isRecord(raw) ? raw.areas : undefined;
  const entities: HaRegEntity[] = [];
  const seen = new Set<string>();
  const areaRows = list(areas, MAX_AREAS, (r) => {
    const area = areaOf({ id: r.id, name: r.name, floor_id: r.floor });
    if (!area) return undefined;
    for (const e of Array.isArray(r.entities) ? r.entities : []) {
      if (
        typeof e !== 'string' ||
        !ENTITY_ID.test(e) ||
        seen.has(e) ||
        entities.length >= MAX_REG_ENTITIES
      )
        continue;
      seen.add(e);
      entities.push({
        id: e,
        deviceId: null,
        areaId: area.id,
        disabled: false,
        hidden: false,
        category: null,
      });
    }
    return area;
  });
  return {
    source: 'template',
    floors: list(floors, MAX_FLOORS, floorOf).map((f) => ({ ...f, level: guessLevel(f.name) })),
    areas: areaRows,
    devices: [],
    entities,
  };
}

/** The browser's check of what /api/ha/registry sent; null when it is not a registry. Same limits as the server. */
export function parseRegistry(raw: unknown): HaRegistry | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.areas) || !Array.isArray(raw.entities)) return null;
  return {
    source: raw.source === 'websocket' ? 'websocket' : 'template',
    floors: list(raw.floors, MAX_FLOORS, floorOf),
    areas: list(raw.areas, MAX_AREAS, areaOf),
    devices: list(raw.devices, MAX_DEVICES, deviceOf),
    entities: list(raw.entities, MAX_REG_ENTITIES, entityOf),
  };
}

/** Entity id -> its effective area: its own, else its device's. */
export function entityAreas(reg: HaRegistry): Map<string, string | null> {
  const device = new Map(reg.devices.map((d) => [d.id, d.areaId]));
  const out = new Map<string, string | null>();
  for (const e of reg.entities)
    out.set(e.id, e.areaId ?? (e.deviceId ? (device.get(e.deviceId) ?? null) : null));
  return out;
}
