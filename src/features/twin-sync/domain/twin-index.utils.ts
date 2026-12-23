// One look at the plan and Home Assistant that every check of the diff shares: where each entity id is bound on the plan, which room each piece is in, which rooms stand
// for which areas, and which area each entity is in. Built once per diff, with maps, so 2000 entities and 300 pieces stay cheap. Pure.
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { roomAreaIds, type HaArea } from '@/features/devices/domain/ha-areas.utils';
import { isOutdoorFloor } from '@/features/polyhaven/domain/materials.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { roomAtLevel } from '@/features/plans/domain/geometry.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';
import type { BindingRef } from './twin-finding.model';
import { entityAreas, type HaRegEntity, type HaRegistry } from './twin-registry.model';

export type Binding = {
  entity: string;
  ref: BindingRef;
  /** The host room (never an alcove) the bound piece is in, when it is in one. */
  roomId?: string;
  /** The catalog kind of a bound item. */
  kind?: string;
  /** The piece is rack equipment: its place is its rack's, so "move it to another room" is never offered. */
  mounted?: true;
};

export type TwinContext = {
  plan: Plan;
  states: Record<string, HAState>;
  registry: HaRegistry;
  now: number;
  today: string;
  regEntity: Map<string, HaRegEntity>;
  /** Effective area of every entity the registry knows. */
  entityArea: Map<string, string | null>;
  areaList: HaArea[];
  areaIds: Set<string>;
  hostRooms: Room[];
  roomById: Map<string, Room>;
  /** Area id -> the host rooms that stand for it (explicit link, else the name match), largest first. */
  areaRooms: Map<string, Room[]>;
  /** Host room id -> the registered area ids it stands for. */
  roomAreas: Map<string, string[]>;
  bindings: Binding[];
  boundEntities: Set<string>;
  /** Entities by domain that no piece of the plan is bound to, for relink suggestions. */
  freeByDomain: Map<string, string[]>;
};

const ITEM_PARAM_ENTITIES = /^[a-zA-Z]*Entity$/;

/** Every entity id stored in the plan, with where it is stored. */
export function bindingsOf(
  plan: Plan,
  hostOf: (x: number, y: number, level: string) => string | undefined,
): Binding[] {
  const out: Binding[] = [];
  for (const i of plan.items) {
    const roomId = hostOf(i.x, i.y, levelIdOf(plan, i));
    const base = {
      ...(roomId ? { roomId } : {}),
      kind: i.kind,
      ...(i.mount ? { mounted: true as const } : {}),
    };
    if (i.entity)
      out.push({ entity: i.entity, ref: { site: 'item', id: i.id, field: 'entity' }, ...base });
    for (const [key, v] of Object.entries(i.params ?? {}))
      if (ITEM_PARAM_ENTITIES.test(key) && typeof v === 'string' && v.includes('.'))
        out.push({ entity: v, ref: { site: 'item', id: i.id, field: 'param', key }, ...base });
    for (const e of i.entities ?? [])
      out.push({
        entity: e,
        ref: { site: 'item', id: i.id, field: 'entities', entity: e },
        ...base,
      });
    for (const key of ['door', 'rearDoor'] as const) {
      const door = i.rack?.[key];
      if (door)
        out.push({ entity: door, ref: { site: 'item', id: i.id, field: 'door', key }, ...base });
    }
    if (i.rack?.light?.entity)
      out.push({
        entity: i.rack.light.entity,
        ref: { site: 'item', id: i.id, field: 'light' },
        ...base,
      });
  }
  for (const o of plan.openings)
    if (o.entity)
      out.push({ entity: o.entity, ref: { site: 'opening', id: o.id, field: 'entity' } });
  for (const r of plan.rooms) {
    const roomId = r.parent ?? r.id;
    if (r.tempEntity)
      out.push({
        entity: r.tempEntity,
        ref: { site: 'room', id: r.id, field: 'tempEntity' },
        roomId,
      });
    if (r.humidityEntity)
      out.push({
        entity: r.humidityEntity,
        ref: { site: 'room', id: r.id, field: 'humidityEntity' },
        roomId,
      });
    for (const e of r.presenceEntities ?? [])
      out.push({
        entity: e,
        ref: { site: 'room', id: r.id, field: 'presenceEntities', entity: e },
        roomId,
      });
    for (const e of r.powerEntities ?? [])
      out.push({
        entity: e,
        ref: { site: 'room', id: r.id, field: 'powerEntities', entity: e },
        roomId,
      });
    for (const e of r.fans ?? [])
      out.push({ entity: e, ref: { site: 'room', id: r.id, field: 'fans', entity: e }, roomId });
  }
  for (const f of plan.flows ?? [])
    if (f.entity) out.push({ entity: f.entity, ref: { site: 'flow', id: f.id, field: 'entity' } });
  return out;
}

/** A stable text for a binding, used inside finding ids. */
export const refKey = (r: BindingRef): string =>
  r.site === 'item' && (r.field === 'param' || r.field === 'door')
    ? `item.${r.id}.${r.key}`
    : 'entity' in r
      ? `${r.site}.${r.id}.${r.field}.${r.entity}`
      : `${r.site}.${r.id}.${r.field}`;

export function buildContext(input: {
  plan: Plan;
  states: Record<string, HAState>;
  registry: HaRegistry;
  now: number;
  today: string;
}): TwinContext {
  const { plan, states, registry } = input;
  const regEntity = new Map(registry.entities.map((e) => [e.id, e]));
  const entityArea = entityAreas(registry);
  const areaList: HaArea[] = registry.areas.map((a) => ({ id: a.id, name: a.name }));
  const areaIds = new Set(areaList.map((a) => a.id));
  const hostRooms = plan.rooms.filter((r) => !r.parent);
  const roomById = new Map(plan.rooms.map((r) => [r.id, r]));
  const hostOf = (x: number, y: number, level: string): string | undefined => {
    const r = roomAtLevel(plan, level, x, y);
    return r ? (r.parent ?? r.id) : undefined;
  };
  const roomAreas = new Map<string, string[]>();
  const areaRooms = new Map<string, Room[]>();
  for (const r of [...hostRooms].sort((a, b) => b.w * b.h - a.w * a.h)) {
    const ids = roomAreaIds(plan, r, areaList).filter((id) => areaIds.has(id));
    roomAreas.set(r.id, ids);
    for (const id of ids) areaRooms.set(id, [...(areaRooms.get(id) ?? []), r]);
  }
  const bindings = bindingsOf(plan, hostOf);
  const boundEntities = new Set(bindings.map((b) => b.entity));
  const freeByDomain = new Map<string, string[]>();
  for (const id of Object.keys(states)) {
    if (boundEntities.has(id)) continue;
    const d = domainOf(id);
    freeByDomain.set(d, [...(freeByDomain.get(d) ?? []), id]);
  }
  return {
    ...input,
    regEntity,
    entityArea,
    areaList,
    areaIds,
    hostRooms,
    roomById,
    areaRooms,
    roomAreas,
    bindings,
    boundEntities,
    freeByDomain,
  };
}

/** The room an indoor/outdoor check should care about: rooms on a garden floor are not asked to be linked to an area. */
export const isIndoorRoom = (r: Room): boolean => !isOutdoorFloor(r.floor);

export const nameOfEntity = (states: Record<string, HAState>, id: string): string =>
  states[id]?.attributes.friendly_name?.trim() || id;

// ---- name similarity (for relinking a renamed entity and pairing a room with an area) -----------------------------------------------------------------------

const GENERIC = new Set([
  'room',
  'the',
  'and',
  'a',
  'sensor',
  'light',
  'switch',
  'state',
  'zimmer',
]);
export const tokensOf = (s: string): string[] =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !/^\d+$/.test(w) && !GENERIC.has(w));

/** 0..1: how much of the shorter name's words appear in the other (Jaccard blended with containment). */
export function similarity(a: string, b: string): number {
  const ta = new Set(tokensOf(a));
  const tb = new Set(tokensOf(b));
  if (!ta.size || !tb.size) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  const union = ta.size + tb.size - common;
  return 0.5 * (common / union) + 0.5 * (common / Math.min(ta.size, tb.size));
}
