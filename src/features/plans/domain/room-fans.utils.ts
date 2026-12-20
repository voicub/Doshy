// A room's fans: the entities the owner set on the room (`Room.fans`, one of Home Assistant's `fan.*` or a switch that drives the extractor: a two gang wall switch lists
// its "Fan" gang as a `switch.*`) plus the fan pieces placed in it. The room chip, the rooms rail, the Room bar, the device list and the typed commands all ask here, so
// "the bathroom fan" means the same thing everywhere. Pure.
import { isFanEntity, isFanKind } from '@/features/devices/domain/entity-class.utils';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { roomItems } from './rooms.utils';
import type { Plan, Room } from './plan.model';

/** How many fans one room may name: a house has one extractor per bathroom, a loft a few. */
export const MAX_ROOM_FANS = 6;

const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
/** What may be a room's fan: a fan, or a switch (or helper) that switches one. */
export const FAN_DOMAINS: readonly string[] = ['fan', 'switch', 'input_boolean'];

/** `room.fans` made valid: well-formed ids of a fan or switch domain, each once, at most MAX_ROOM_FANS. Undefined when none is left, so a room without fans stays without the field. */
export function sanitizeRoomFans(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: string[] = [];
  for (const v of raw) {
    if (out.length >= MAX_ROOM_FANS) break;
    if (typeof v !== 'string' || v.length > 255 || !ENTITY.test(v)) continue;
    if (!FAN_DOMAINS.includes(domainOf(v)) || out.includes(v)) continue;
    out.push(v);
  }
  return out.length ? out : undefined;
}

/** A plan loaded from anywhere with every room's `fans` made valid. The same object when nothing needs fixing; a room without fans stays without. */
export function withRoomFans(plan: Plan): Plan {
  if (!plan.rooms.some((r) => r.fans !== undefined)) return plan;
  const rooms = plan.rooms.map((r): Room => {
    if (r.fans === undefined) return r;
    const clean = sanitizeRoomFans(r.fans);
    if (clean && clean.length === r.fans.length && clean.every((e, i) => e === r.fans?.[i]))
      return r;
    const { fans: _dropped, ...rest } = r;
    return clean ? { ...rest, fans: clean } : rest;
  });
  return rooms.some((r, i) => r !== plan.rooms[i]) ? { ...plan, rooms } : plan;
}

/** The room that owns the chip: an alcove belongs to its parent. */
export const hostRoom = (plan: Plan, room: Room): Room =>
  (room.parent ? plan.rooms.find((r) => r.id === room.parent) : undefined) ?? room;

/** The fans named on the room, its alcoves included (they share the chip and the entities of their host). */
export function explicitRoomFans(plan: Plan, room: Room): string[] {
  const host = hostRoom(plan, room);
  const group = [host, ...plan.rooms.filter((r) => r.parent === host.id)];
  return [...new Set(group.flatMap((r) => r.fans ?? []))];
}

/** A piece that is the room's fan: it drives a fan (by name, id or icon: src/features/devices/domain/entity-class.utils.ts), or it is a fan piece on a switch. */
const placedFan = (kind: string, entity: string, st: HAState | undefined): boolean =>
  isFanEntity(entity, st, kind) || (isFanKind(kind) && FAN_DOMAINS.includes(domainOf(entity)));

/**
 * The room's fans, in order and each once: the ones set on the room, then the fan pieces standing in it (alcoves included). `states` give the friendly names that tell a fan
 * switch from a light; without them only ids and pieces decide.
 */
export function roomFans(plan: Plan, room: Room, states?: Record<string, HAState>): string[] {
  const placed = roomItems(plan, hostRoom(plan, room)).flatMap((i) =>
    i.entity && placedFan(i.kind, i.entity, states?.[i.entity]) ? [i.entity] : [],
  );
  return [...new Set([...explicitRoomFans(plan, room), ...placed])];
}

/**
 * Fans Home Assistant puts in the room's areas that the room does not have yet: a suggestion for the editor and the twin check, never added silently. `areaOf` says which area
 * an entity is in (the registry, or the area list the editor loaded).
 */
export function areaFanSuggestions(
  states: Record<string, HAState>,
  areaOf: (entity: string) => string | null | undefined,
  areaIds: readonly string[],
  have: readonly string[],
): string[] {
  const areas = new Set(areaIds);
  return Object.keys(states)
    .filter((e) => {
      const a = areaOf(e);
      return !!a && areas.has(a) && !have.includes(e) && isFanEntity(e, states[e]);
    })
    .sort();
}

export type RoomFanState = {
  total: number;
  /** Answering (not unavailable or unknown). */
  available: number;
  on: number;
  /** The highest speed of the fans that are on and report one, in percent. */
  speedPct?: number;
};

const answering = (st: HAState | undefined): st is HAState =>
  !!st && st.state !== 'unavailable' && st.state !== 'unknown';

/** How the fans stand: how many, how many answer, how many are on and how fast the quickest turns. */
export function roomFanState(
  states: Record<string, HAState>,
  ids: readonly string[],
): RoomFanState {
  const here = ids.map((id) => states[id]).filter(answering);
  const running = here.filter((s) => s.state === 'on');
  const speeds = running.flatMap((s) => {
    const p = s.attributes.percentage;
    return typeof p === 'number' && Number.isFinite(p) ? [Math.round(p)] : [];
  });
  return {
    total: ids.length,
    available: here.length,
    on: running.length,
    ...(speeds.length ? { speedPct: Math.max(...speeds) } : {}),
  };
}

/** What one tap switches: the fans that are on when any is, else every fan that answers. Never a fan that is unavailable. */
export function fanTargets(ids: readonly string[], states: Record<string, HAState>): string[] {
  const here = ids.filter((id) => answering(states[id]));
  const running = here.filter((id) => states[id].state === 'on');
  return running.length ? running : here;
}

/** The name of the control for a screen reader and its tooltip: "Bathroom fan, on at 60%. Switch off." */
export function roomFanLabel(roomName: string, s: RoomFanState): string {
  const noun = s.total === 1 ? 'fan' : 'fans';
  if (s.available === 0) return `${roomName} ${noun}, unavailable.`;
  const speed = s.speedPct !== undefined ? ` at ${s.speedPct}%` : '';
  const state =
    s.total === 1 ? (s.on ? `on${speed}` : 'off') : `${s.on} of ${s.total} on${s.on ? speed : ''}`;
  return `${roomName} ${noun}, ${state}. ${s.on ? 'Switch off.' : 'Switch on.'}`;
}
