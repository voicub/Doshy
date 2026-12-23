// Applies the fixes of the twin health panel to a plan. A fix is data (src/features/twin-sync/domain/twin-finding.model.ts `FixAction`); a list of them is applied in one
// pass and returned as one plan, so a bulk fix is ONE undo step. Nothing here touches Home Assistant: every fix is an edit of the plan. Pure.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { LIGHT_ICON_IDS } from '@/features/devices/domain/device-icons.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { openingRooms } from '@/features/plans/domain/openings.utils';
import type { Item, Opening, Plan, Room } from '@/features/plans/domain/plan.model';
import { sanitizeRoomFans } from '@/features/plans/domain/room-fans.utils';
import { placedHeight } from '@/features/plans/domain/voids.utils';
import { uid } from '@/core/utils/uid.utils';
import { addToBestRack } from '@/features/racks/domain/rack-twin-fix.utils';
import type { BindingRef, FixAction, Placement } from './twin-finding.model';
import { bindingsOf } from './twin-index.utils';
import { spotOf } from './twin-kinds.utils';
import { spotInRoom, takenBoxes } from './twin-layout.utils';
import { ignoreIn, snoozeIn } from './twin-prefs.utils';
import type { HaRegistry } from './twin-registry.model';
import { addAreaRooms } from './twin-sync-rooms.utils';

export type FixContext = {
  /** The registry, for fixes that add a room for an area. */
  registry?: HaRegistry;
  /** YYYY-MM-DD, for ignore and snooze. */
  today: string;
  newId?: () => string;
  /** How many devices each area has, to size a room added for it (the diff knows). */
  areaDevices?: Record<string, number>;
};

// ---- links --------------------------------------------------------------------------------------------------------------------------------------------

const without = <T extends object, K extends keyof T>(o: T, key: K): Omit<T, K> => {
  const { [key]: _gone, ...rest } = o;
  return rest;
};

/** The plan with the entity at `ref` replaced (or, with undefined, removed). */
export function rebind(plan: Plan, ref: BindingRef, entity: string | undefined): Plan {
  switch (ref.site) {
    case 'item':
      return {
        ...plan,
        items: plan.items.map((i): Item => {
          if (i.id !== ref.id) return i;
          if (ref.field === 'entity') return entity ? { ...i, entity } : without(i, 'entity');
          if (ref.field === 'entities') {
            const list = (i.entities ?? []).flatMap((e) =>
              e === ref.entity ? (entity ? [entity] : []) : [e],
            );
            return list.length ? { ...i, entities: list } : without(i, 'entities');
          }
          if (ref.field === 'door') {
            const rack = { ...i.rack };
            if (entity) rack[ref.key] = entity;
            else delete rack[ref.key];
            return Object.keys(rack).length ? { ...i, rack } : without(i, 'rack');
          }
          if (ref.field === 'light') {
            const { entity: _gone, ...look } = i.rack?.light ?? {};
            const light = entity ? { ...look, entity } : look;
            const { light: _old, ...meta } = i.rack ?? {};
            const rack = Object.keys(light).length ? { ...meta, light } : meta;
            return Object.keys(rack).length ? { ...i, rack } : without(i, 'rack');
          }
          const params = { ...i.params };
          if (entity) params[ref.key] = entity;
          else delete params[ref.key];
          return Object.keys(params).length ? { ...i, params } : without(i, 'params');
        }),
      };
    case 'opening':
      return {
        ...plan,
        openings: plan.openings.map((o): Opening =>
          o.id !== ref.id ? o : entity ? { ...o, entity } : without(o, 'entity'),
        ),
      };
    case 'flow':
      return {
        ...plan,
        flows: plan.flows?.map((f) =>
          f.id !== ref.id ? f : entity ? { ...f, entity } : without(f, 'entity'),
        ),
      };
    case 'room':
      return {
        ...plan,
        rooms: plan.rooms.map((r): Room => {
          if (r.id !== ref.id) return r;
          if (ref.field === 'tempEntity' || ref.field === 'humidityEntity')
            return entity ? { ...r, [ref.field]: entity } : without(r, ref.field);
          const old = 'entity' in ref ? ref.entity : '';
          const list = (r[ref.field] ?? []).flatMap((e) =>
            e === old ? (entity ? [entity] : []) : [e],
          );
          const next = [...new Set(list)];
          return next.length ? { ...r, [ref.field]: next } : without(r, ref.field);
        }),
      };
  }
}

const patchRoom = (plan: Plan, id: string, patch: Partial<Room>): Plan => ({
  ...plan,
  rooms: plan.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)),
});

function setRoomFans(plan: Plan, roomId: string, entities: string[]): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  const fans = sanitizeRoomFans([...(room.fans ?? []), ...entities]);
  const same = fans?.length === room.fans?.length;
  return !fans || same ? plan : patchRoom(plan, roomId, { fans });
}

function linkArea(plan: Plan, roomId: string, areaId: string): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room || (room.areas ?? []).includes(areaId)) return plan;
  return patchRoom(plan, roomId, { areas: [...(room.areas ?? []), areaId] });
}

// ---- placing ------------------------------------------------------------------------------------------------------------------------------------------

const levelField = (room: Room): { level?: string } => (room.level ? { level: room.level } : {});

/** A door or window of the room that no entity drives yet, of the kind a contact sensor or cover wants. */
function freeOpening(plan: Plan, room: Room, on: 'door' | 'window' | 'any'): Opening | undefined {
  const level = levelIdOf(plan, room);
  return plan.openings.find(
    (o) =>
      !o.entity &&
      levelIdOf(plan, o) === level &&
      (on === 'any' || o.type === on) &&
      openingRooms(plan, o).rooms.some((r) => r.id === room.id),
  );
}

export function placeOne(plan: Plan, p: Placement, newId: () => string): Plan {
  const room = plan.rooms.find((r) => r.id === p.roomId);
  if (!room) return plan;
  const { pick } = p;
  if (pick.role === 'temp' && !room.tempEntity)
    return patchRoom(plan, room.id, { tempEntity: p.entity });
  if (pick.role === 'humidity' && !room.humidityEntity)
    return patchRoom(plan, room.id, { humidityEntity: p.entity });
  if (pick.role === 'contact') {
    const o = freeOpening(plan, room, pick.contactOn ?? 'any');
    if (o) return rebind(plan, { site: 'opening', id: o.id, field: 'entity' }, p.entity);
  }
  const def = CATALOG[pick.kind];
  if (!def) return plan;
  const at = spotInRoom(room, pick.kind, takenBoxes(plan, room, spotOf(pick.kind)));
  const item: Item = {
    id: newId(),
    kind: pick.kind,
    x: at.x,
    y: at.y,
    rot: at.rot,
    w: def.w,
    d: def.d,
    h: placedHeight(plan, levelIdOf(plan, room), pick.kind),
    entity: p.entity,
    ...levelField(room),
  };
  return { ...plan, items: [...plan.items, item] };
}

function moveItem(plan: Plan, itemId: string, roomId: string): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  const item = plan.items.find((i) => i.id === itemId);
  if (!room || !item) return plan;
  const at = spotInRoom(room, item.kind, takenBoxes(plan, room, spotOf(item.kind)));
  const moved: Item = { ...item, x: at.x, y: at.y, rot: at.rot, ...levelField(room) };
  return { ...plan, items: plan.items.map((i) => (i.id === itemId ? moved : i)) };
}

/** The piece drawn as another kind: same entity, spot, turn and level; the size and height are the new kind's, the old finish and a bulb icon are dropped. */
function setKind(plan: Plan, itemId: string, kind: string): Plan {
  const item = plan.items.find((i) => i.id === itemId);
  const def = CATALOG[kind];
  if (!item || !def || item.kind === kind) return plan;
  const { color: _finish, params, ...rest } = item;
  const kept = Object.fromEntries(
    Object.entries(params ?? {}).filter(
      ([k, v]) => !(k === 'icon' && LIGHT_ICON_IDS.includes(`${v}`)),
    ),
  );
  const next: Item = {
    ...rest,
    kind,
    w: def.w,
    d: def.d,
    h: placedHeight(plan, levelIdOf(plan, item), kind),
    ...(Object.keys(kept).length ? { params: kept } : {}),
  };
  return { ...plan, items: plan.items.map((i) => (i.id === itemId ? next : i)) };
}

// ---- one pass -----------------------------------------------------------------------------------------------------------------------------------------

/**
 * Apply the fixes in a fixed order: links first, then rooms for areas, then new pieces and moves, then what the owner chose to leave alone. A placement for an entity the
 * plan already shows is skipped, so running the same fixes twice changes nothing the second time.
 */
export function applyActions(plan: Plan, actions: readonly FixAction[], ctx: FixContext): Plan {
  const newId = ctx.newId ?? uid;
  let next = plan;
  for (const a of actions) {
    if (a.type === 'relink') next = rebind(next, a.ref, a.entity);
    else if (a.type === 'unbind') next = rebind(next, a.ref, undefined);
    else if (a.type === 'link-area') next = linkArea(next, a.roomId, a.areaId);
    else if (a.type === 'set-room-fans') next = setRoomFans(next, a.roomId, a.entities);
  }
  const areas = actions.flatMap((a) => (a.type === 'add-room' ? [a.areaId] : []));
  if (areas.length && ctx.registry)
    next = addAreaRooms(next, ctx.registry, areas, ctx.areaDevices ?? {}, newId).plan;
  const bound = new Set(bindingsOf(next, () => undefined).map((b) => b.entity));
  for (const a of actions) {
    if (a.type === 'place' && !bound.has(a.placement.entity)) {
      next = placeOne(next, a.placement, newId);
      bound.add(a.placement.entity);
    } else if (a.type === 'move-item') next = moveItem(next, a.itemId, a.roomId);
    else if (a.type === 'set-kind') next = setKind(next, a.itemId, a.kind);
    else if (a.type === 'rack-add') next = addToBestRack(next, a.gear);
  }
  for (const a of actions) {
    if (a.type === 'ignore') next = ignoreIn(next, a.ids, ctx.today, a.reason);
    else if (a.type === 'snooze') next = snoozeIn(next, a.ids, ctx.today, a.days);
  }
  return next;
}
