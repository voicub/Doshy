// Occupancy, step one: collect what every sensor of the plan says about every room. A signal is one sensor's current word ("on since 14:02", "went off 40 s ago",
// "sees two targets"); occupancy-fusion.utils.ts turns the signals of a room into a confidence. Pure: the clock (`now`) is a parameter, so a replayed past is the same code.
import { roomAreaIds, type HaArea } from '@/features/devices/domain/ha-areas.utils';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Item, Plan, Pt, Room } from '@/features/plans/domain/plan.model';
import { fieldOf, isPresenceKind, lookPoint, planTargets } from './occupancy-field.utils';

export type SignalKind = 'target' | 'presence' | 'motion' | 'door';

export type Signal = {
  kind: SignalKind;
  entity: string;
  /** The sensor reads "somebody" right now (a door has no such state: it only decays). */
  on: boolean;
  /** When the reading last changed (ms). */
  at: number;
  /** Plain words about it, without the age (the fusion adds it). */
  name: string;
  /** Open or closed, for a door. */
  open?: boolean;
  /** How many people a radar sees. */
  count?: number;
};

export type RoomSignals = {
  signals: Signal[];
  targets: Pt[];
  /** A count a sensor reports itself, when larger than what is visible. */
  reported: number;
  /** Where the sensor that fired last stands (its look point), if it is an item of this room. */
  anchor?: Pt;
};

export type SignalContext = {
  plan: Plan;
  states: Record<string, HAState>;
  areas: readonly HaArea[];
  entityArea: Record<string, string | null>;
  now: number;
};

const PRESENCE_CLASSES = ['motion', 'occupancy', 'presence'];
/** A door that moved within this long still hints at somebody passing (ms). */
export const DOOR_WINDOW_MS = 60_000;
/** How far from a door, on each side, to look for the room it opens into (m). */
const DOOR_PROBE = 0.7;

const finiteTime = (iso: string | undefined): number | undefined => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

/** When the entity last changed; `now` when it does not say (then it counts as just changed). */
export const changedAt = (st: HAState | undefined, now: number): number =>
  finiteTime(st?.last_changed) ?? finiteTime(st?.last_updated) ?? now;

export const nameOf = (id: string, st: HAState | undefined): string =>
  st?.attributes.friendly_name?.trim() || id;

const kindOfSensor = (st: HAState): SignalKind =>
  st.attributes.device_class === 'motion' ? 'motion' : 'presence';

const isPresenceSensor = (st: HAState | undefined): st is HAState =>
  !!st &&
  domainOf(st.entity_id) === 'binary_sensor' &&
  PRESENCE_CLASSES.includes(st.attributes.device_class ?? '');

export const hostOf = (r: Room): string => r.parent ?? r.id;

const inside = (r: Room, p: Pt): boolean =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** The room (as its host: an alcove answers as the room it belongs to) that holds a point on a storey, the smallest when rooms overlap. */
export function roomAt(plan: Plan, level: string, p: Pt): Room | undefined {
  let best: Room | undefined;
  for (const r of plan.rooms)
    if (levelIdOf(plan, r) === level && inside(r, p) && (!best || r.w * r.h < best.w * best.h))
      best = r;
  return best && (plan.rooms.find((h) => h.id === best.parent) ?? best);
}

/** Presence-like binary sensors by Home Assistant area, for rooms that did not list their sensors. */
function sensorsByArea(c: SignalContext): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [entity, area] of Object.entries(c.entityArea)) {
    if (!area || !isPresenceSensor(c.states[entity])) continue;
    out.set(area, [...(out.get(area) ?? []), entity]);
  }
  return out;
}

function sensorSignal(entity: string, st: HAState, now: number): Signal | null {
  if (st.state !== 'on' && st.state !== 'off') return null; // unknown / unavailable: says nothing
  return {
    kind: kindOfSensor(st),
    entity,
    on: st.state === 'on',
    at: changedAt(st, now),
    name: nameOf(entity, st),
  };
}

/** The wall of an opening and the two rooms it joins: the rooms a few decimetres to each side of its middle. */
function doorRooms(plan: Plan, o: Plan['openings'][number]): Room[] {
  const w = plan.walls.find((x) => x.id === o.wallId);
  if (!w) return [];
  const dx = w.b.x - w.a.x;
  const dy = w.b.y - w.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [];
  const mid = { x: w.a.x + dx * o.t, y: w.a.y + dy * o.t };
  const nx = -dy / len;
  const ny = dx / len;
  const level = levelIdOf(plan, o);
  const found = [1, -1]
    .map((s) =>
      roomAt(plan, level, { x: mid.x + nx * DOOR_PROBE * s, y: mid.y + ny * DOOR_PROBE * s }),
    )
    .filter((r): r is Room => !!r);
  return [...new Map(found.map((r) => [r.id, r])).values()];
}

/** Everything the plan's sensors say, per room (by host room id). */
export function gatherSignals(c: SignalContext): Map<string, RoomSignals> {
  const { plan, states, now } = c;
  const out = new Map<string, RoomSignals>();
  const get = (id: string): RoomSignals => {
    const hit = out.get(id);
    if (hit) return hit;
    const fresh: RoomSignals = { signals: [], targets: [], reported: 0 };
    out.set(id, fresh);
    return fresh;
  };
  const has = (roomId: string, entity: string) =>
    get(roomId).signals.some((s) => s.entity === entity && s.kind !== 'door');
  const itemOf = new Map<string, Item>();
  for (const it of plan.items) if (it.entity && !itemOf.has(it.entity)) itemOf.set(it.entity, it);

  // 1. the sensors a room lists, else the presence sensors of its Home Assistant areas
  const byArea = sensorsByArea(c);
  for (const host of plan.rooms.filter((r) => !r.parent)) {
    const group = plan.rooms.filter((r) => r.id === host.id || r.parent === host.id);
    const listed = group.flatMap((r) => r.presenceEntities ?? []);
    const ids = listed.length
      ? listed
      : roomAreaIds(plan, host, [...c.areas]).flatMap((a) => byArea.get(a) ?? []);
    for (const entity of new Set(ids)) {
      const st = states[entity];
      const sig = st ? sensorSignal(entity, st, now) : null;
      if (sig) get(host.id).signals.push(sig);
    }
  }

  // 2. presence sensors standing in a room (items), their radar targets and the spot to look at
  for (const it of plan.items) {
    const entity = it.entity;
    const st = entity ? states[entity] : undefined;
    if (!entity || !st || !(isPresenceKind(it.kind) || isPresenceSensor(st))) continue;
    const level = levelIdOf(plan, it);
    const home = roomAt(plan, level, it);
    if (home && !has(home.id, entity)) {
      const sig = sensorSignal(entity, st, now);
      if (sig) get(home.id).signals.push(sig);
    }
    const seen = planTargets(it, states, entity);
    if (!seen) continue;
    const perRoom = new Map<string, Pt[]>();
    for (const p of seen.points) {
      const room = roomAt(plan, level, p);
      if (room) perRoom.set(room.id, [...(perRoom.get(room.id) ?? []), p]);
    }
    for (const [roomId, points] of perRoom) {
      const r = get(roomId);
      r.targets.push(...points);
      r.signals.push({
        kind: 'target',
        entity,
        on: true,
        at: changedAt(st, now),
        name: nameOf(entity, st),
        count: points.length,
      });
    }
    if (home && seen.count !== undefined)
      get(home.id).reported = Math.max(get(home.id).reported, seen.count);
  }

  // 3. doors and windows that moved a moment ago: somebody passed
  for (const o of plan.openings) {
    const st = o.entity ? states[o.entity] : undefined;
    if (!o.entity || !st || o.type === 'window') continue;
    if (st.state !== 'on' && st.state !== 'off' && st.state !== 'open' && st.state !== 'closed')
      continue;
    const at = changedAt(st, now);
    if (now - at > DOOR_WINDOW_MS || now < at) continue;
    for (const room of doorRooms(plan, o))
      get(room.id).signals.push({
        kind: 'door',
        entity: o.entity,
        on: false,
        at,
        name: nameOf(o.entity, st),
        open: st.state === 'on' || st.state === 'open',
      });
  }

  // 4. the spot of the sensor that fired last (a person is probably near it)
  for (const [roomId, r] of out) {
    const room = plan.rooms.find((x) => x.id === roomId);
    const level = room ? levelIdOf(plan, room) : undefined;
    let newest = -Infinity;
    for (const s of r.signals) {
      const it = s.kind === 'door' ? undefined : itemOf.get(s.entity);
      if (!it || s.at <= newest || !room || levelIdOf(plan, it) !== level) continue;
      const here = roomAt(plan, level ?? '', it);
      if (here?.id !== roomId) continue;
      newest = s.at;
      r.anchor = isPresenceKind(it.kind) ? lookPoint(it, fieldOf(it)) : { x: it.x, y: it.y };
    }
  }
  return out;
}
