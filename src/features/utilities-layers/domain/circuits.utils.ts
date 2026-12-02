// Circuits: which breaker feeds which item or room. The edits return a new plan (or the same one when nothing changes); the queries answer "which breaker feeds this socket"
// and "what is on circuit 4". Pure. Items and rooms that no longer exist are ignored everywhere, so deleting furniture never needs a clean-up pass.
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { roomAtLevel } from '@/features/plans/domain/geometry.utils';
import type { Item, Plan, Room } from '@/features/plans/domain/plan.model';
import { CIRCUIT_PALETTE, DEFAULT_AMPS, LIMITS, MAINS_VOLTS, type Circuit } from './infra.model';
import { circuitOf, setInfra } from './infra.utils';

type Holder = Pick<Plan, 'items' | 'rooms' | 'levels'> & { infra?: Plan['infra'] };

/** The kind of the consumer unit item. */
export const PANEL_KIND = 'lv_fuse_box';

export const circuitsOf = (plan: Pick<Plan, 'infra'>): Circuit[] => plan.infra?.circuits ?? [];
export const ampsOf = (c: Pick<Circuit, 'amps'>): number => c.amps ?? DEFAULT_AMPS;
/** What the breaker trips at, in watts. */
export const ratedWatts = (c: Pick<Circuit, 'amps'>): number => ampsOf(c) * MAINS_VOLTS;
export const colorOf = (c: Circuit, index: number): string =>
  c.color ?? CIRCUIT_PALETTE[index % CIRCUIT_PALETTE.length];

const write = <P extends Holder>(plan: P, circuits: Circuit[]): P =>
  setInfra(plan, { ...plan.infra, circuits: circuits.length ? circuits : undefined });

export function newCircuitId(plan: Pick<Plan, 'infra'>, random: () => number = Math.random) {
  const taken = new Set(circuitsOf(plan).map((c) => c.id));
  for (;;) {
    const id = `ckt-${Math.floor(random() * 0xffffff).toString(36)}`;
    if (!taken.has(id)) return id;
  }
}

/** Add a circuit; an invalid one, a repeated id or a full list leaves the plan as it was. */
export function addCircuit<P extends Holder>(plan: P, circuit: Circuit): P {
  const c = circuitOf(circuit);
  const list = circuitsOf(plan);
  if (!c || list.length >= LIMITS.circuits || list.some((x) => x.id === c.id)) return plan;
  return write(plan, [...list, c]);
}

/** Change a circuit's name, rating, sensor, panel or colour (never its id or what it feeds: see `assign`). */
export function patchCircuit<P extends Holder>(
  plan: P,
  id: string,
  patch: Partial<Pick<Circuit, 'name' | 'amps' | 'entity' | 'panel' | 'color'>>,
): P {
  const list = circuitsOf(plan);
  const at = list.findIndex((c) => c.id === id);
  if (at < 0) return plan;
  const { name, amps, entity, panel, color, ...rest } = { ...list[at], ...patch, id };
  const next = circuitOf({
    ...rest,
    id,
    name,
    amps,
    entity: entity || undefined,
    panel: panel || undefined,
    color: color || undefined,
  });
  return next
    ? write(
        plan,
        list.map((c, i) => (i === at ? next : c)),
      )
    : plan;
}

export function removeCircuit<P extends Holder>(plan: P, id: string): P {
  return write(
    plan,
    circuitsOf(plan).filter((c) => c.id !== id),
  );
}

type Refs = { items?: readonly string[]; rooms?: readonly string[] };

/** Put items and rooms on a circuit, taking them off whichever circuit had them. Past the per-circuit cap the extras are left where they were. */
export function assign<P extends Holder>(plan: P, circuitId: string, refs: Refs): P {
  const list = circuitsOf(plan);
  if (!list.some((c) => c.id === circuitId)) return plan;
  const items = new Set(refs.items ?? []);
  const rooms = new Set(refs.rooms ?? []);
  const next = list.map((c) => {
    const keepItems = (c.items ?? []).filter((i) => !items.has(i));
    const keepRooms = (c.rooms ?? []).filter((r) => !rooms.has(r));
    const mine = c.id === circuitId;
    const room = mine ? [...keepRooms, ...rooms].slice(0, LIMITS.refs) : keepRooms;
    const item = mine ? [...keepItems, ...items].slice(0, LIMITS.refs) : keepItems;
    const { items: _i, rooms: _r, ...rest } = c;
    return {
      ...rest,
      ...(item.length ? { items: item } : {}),
      ...(room.length ? { rooms: room } : {}),
    };
  });
  return write(plan, next);
}

/** Take items and rooms off every circuit. */
export function unassign<P extends Holder>(plan: P, refs: Refs): P {
  const items = new Set(refs.items ?? []);
  const rooms = new Set(refs.rooms ?? []);
  return write(
    plan,
    circuitsOf(plan).map((c) => {
      const { items: _i, rooms: _r, ...rest } = c;
      const item = (c.items ?? []).filter((i) => !items.has(i));
      const room = (c.rooms ?? []).filter((r) => !rooms.has(r));
      return {
        ...rest,
        ...(item.length ? { items: item } : {}),
        ...(room.length ? { rooms: room } : {}),
      };
    }),
  );
}

export type Region = { x0: number; y0: number; x1: number; y1: number };

/** What a region drawn on a level holds: items whose centre is inside, rooms whose centre is inside. The consumer unit itself is never in it. */
export function inRegion(plan: Holder, level: string, r: Region): Required<Refs> {
  const x0 = Math.min(r.x0, r.x1),
    x1 = Math.max(r.x0, r.x1),
    y0 = Math.min(r.y0, r.y1),
    y1 = Math.max(r.y0, r.y1);
  const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  return {
    items: plan.items
      .filter((i) => i.kind !== PANEL_KIND && levelIdOf(plan, i) === level && inside(i.x, i.y))
      .map((i) => i.id),
    rooms: plan.rooms
      .filter((r2) => levelIdOf(plan, r2) === level && inside(r2.x + r2.w / 2, r2.y + r2.h / 2))
      .map((r2) => r2.id),
  };
}

/** Assign a drawn region to a circuit: one call, one undo step. */
export const assignRegion = <P extends Holder>(
  plan: P,
  circuitId: string,
  level: string,
  r: Region,
): P => assign(plan, circuitId, inRegion(plan, level, r));

// ---- queries ---------------------------------------------------------------------------------------------------------------------------------------------

export type Feeding = { circuit: Circuit; via: 'item' | 'room'; room?: Room };

/** The room a piece stands in (an alcove counts as its host room). */
export function roomOfItem(plan: Holder, item: Item): Room | undefined {
  const room = roomAtLevel(plan as Plan, levelIdOf(plan, item), item.x, item.y);
  return room && (plan.rooms.find((r) => r.id === room.parent) ?? room);
}

/** Which breaker feeds this item: the one it is assigned to, else the one that feeds its room. */
export function breakerFor(plan: Holder, itemId: string): Feeding | undefined {
  const item = plan.items.find((i) => i.id === itemId);
  if (!item) return undefined;
  const list = circuitsOf(plan);
  const direct = list.find((c) => c.items?.includes(itemId));
  if (direct) return { circuit: direct, via: 'item' };
  const room = roomOfItem(plan, item);
  const viaRoom = room && list.find((c) => c.rooms?.includes(room.id));
  return viaRoom && room ? { circuit: viaRoom, via: 'room', room } : undefined;
}

/**
 * Every item a circuit feeds, once each: the ones assigned to it, and the powered ones (a socket, a linked light or appliance) in a room it owns, because a room's breaker
 * does not feed the sink or the table. The consumer unit is not in the list.
 */
export function itemsOn(plan: Holder, circuitId: string): Item[] {
  const c = circuitsOf(plan).find((x) => x.id === circuitId);
  if (!c) return [];
  return plan.items.filter((i) => {
    if (i.kind === PANEL_KIND) return false;
    const f = breakerFor(plan, i.id);
    return f?.circuit.id === c.id && (f.via === 'item' || isPowered(i));
  });
}

/** The consumer unit of a circuit: the item it names, else the first fuse box. */
export function panelOf(plan: Pick<Plan, 'items'>, c: Circuit): Item | undefined {
  return (
    (c.panel ? plan.items.find((i) => i.id === c.panel) : undefined) ??
    plan.items.find((i) => i.kind === PANEL_KIND)
  );
}

const POWERED_DOMAINS = [
  'light',
  'switch',
  'fan',
  'climate',
  'media_player',
  'vacuum',
  'humidifier',
  'water_heater',
  'lock',
  'siren',
  'camera',
];
const POWERED_KINDS = ['ut_socket', 'ut_switch'];

/** A piece that draws mains power as far as the plan can tell: a linked light, plug, appliance ... or a socket or switch placed on purpose. */
export const isPowered = (i: Item): boolean =>
  POWERED_KINDS.includes(i.kind) ||
  (!!i.entity && POWERED_DOMAINS.includes(i.entity.split('.')[0]));

/** How much of the powered stuff has a breaker: the numbers behind "42 of 60 devices are on a circuit". */
export function coverage(plan: Holder): { powered: number; covered: number; missing: Item[] } {
  const powered = plan.items.filter((i) => i.kind !== PANEL_KIND && isPowered(i));
  const missing = powered.filter((i) => !breakerFor(plan, i.id));
  return { powered: powered.length, covered: powered.length - missing.length, missing };
}

/** What a piece is shown as fed by: its own circuit, or its room's circuit when it draws power (a sink or a table is not fed by a room's breaker). */
export function feedOf(plan: Holder, item: Item): Feeding | undefined {
  const f = breakerFor(plan, item.id);
  return f && (f.via === 'item' || isPowered(item)) ? f : undefined;
}
