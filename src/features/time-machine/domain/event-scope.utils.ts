// The event feed, the scope: which entities belong to "the kitchen", "this device" or "the whole house". Pure.
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { openingPoint } from '@/features/plans/domain/geometry.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';
import { MAX_EVENT_ENTITIES } from './events.model';

export type EventScope =
  { kind: 'house' } | { kind: 'room'; roomId: string } | { kind: 'entity'; entity: string };

/** Domains whose state changes are events (a sensor's reading is a series, not an event): see `meaning` in events.utils.ts. */
const EVENT_DOMAINS = [
  'binary_sensor',
  'cover',
  'lock',
  'light',
  'switch',
  'fan',
  'input_boolean',
  'humidifier',
  'climate',
  'person',
  'device_tracker',
  'media_player',
  'alarm_control_panel',
];
/** At most this many entities are followed for a scope: the busiest house still answers in one logbook round trip. */
export const MAX_SCOPE_ENTITIES = MAX_EVENT_ENTITIES * 3;
/** How far outside a room's rectangle a door or window still counts as the room's (a wall is thick). */
const WALL_REACH = 0.35;

const ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;
export const isEventEntity = (id: string): boolean =>
  ID.test(id) && EVENT_DOMAINS.includes(id.slice(0, id.indexOf('.')));

const inside = (r: Room, x: number, y: number, reach: number): boolean =>
  x >= r.x - reach && x <= r.x + r.w + reach && y >= r.y - reach && y <= r.y + r.h + reach;

/** Entities of a room: devices standing in it, its doors and windows, its presence sensors, the entities of its Home Assistant areas, and those of its alcoves. */
export function roomEventEntities(
  plan: Plan,
  roomId: string,
  entityArea: Record<string, string | null> = {},
): string[] {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const parts = [room, ...plan.rooms.filter((r) => r.parent === room.id)];
  const level = levelIdOf(plan, room);
  const out = new Set<string>();
  const add = (id: string | undefined) => {
    if (id && isEventEntity(id)) out.add(id);
  };
  for (const r of parts) for (const id of r.presenceEntities ?? []) add(id);
  for (const it of plan.items)
    if (levelIdOf(plan, it) === level && parts.some((r) => inside(r, it.x, it.y, 0)))
      add(it.entity);
  for (const o of plan.openings) {
    const wall = plan.walls.find((w) => w.id === o.wallId);
    const at = wall && openingPoint(plan, o);
    if (
      at &&
      levelIdOf(plan, wall) === level &&
      parts.some((r) => inside(r, at.x, at.y, WALL_REACH))
    )
      add(o.entity);
  }
  const areas = parts.flatMap((r) => r.areas ?? []);
  if (areas.length)
    for (const [id, area] of Object.entries(entityArea)) if (area && areas.includes(area)) add(id);
  return [...out].slice(0, MAX_SCOPE_ENTITIES);
}

/** Every event-capable entity the plan links: devices, doors and windows, room presence sensors. */
export function houseEventEntities(plan: Plan): string[] {
  const out = new Set<string>();
  const add = (id: string | undefined) => {
    if (id && isEventEntity(id)) out.add(id);
  };
  for (const it of plan.items) add(it.entity);
  for (const o of plan.openings) add(o.entity);
  for (const r of plan.rooms) for (const id of r.presenceEntities ?? []) add(id);
  return [...out].slice(0, MAX_SCOPE_ENTITIES);
}

/** The entities a scope follows. */
export function scopeEntities(
  plan: Plan,
  scope: EventScope,
  entityArea: Record<string, string | null> = {},
): string[] {
  if (scope.kind === 'entity') return isEventEntity(scope.entity) ? [scope.entity] : [];
  return scope.kind === 'room'
    ? roomEventEntities(plan, scope.roomId, entityArea)
    : houseEventEntities(plan);
}

/** The hours a feed can ask for: the same three spans as the time bar. The logbook only keeps what Home Assistant's recorder keeps (about 10 days by default). */
export const EVENT_HOURS = [24, 168, 720] as const;
export type EventHours = (typeof EVENT_HOURS)[number];
