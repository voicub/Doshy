// Occupancy, the whole pipeline in one call, the privacy filter and the words of the "who is where" list. Pure: states, plan, people and the clock go in, the house comes out.
import type { HaArea } from '@/features/devices/domain/ha-areas.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { hash32 } from '@/features/presence/domain/presence-settings.model';
import type { Resolution } from '@/features/presence/domain/presence.utils';
import { fuseRoom, span } from './occupancy-fusion.utils';
import { assignPeople } from './occupancy-people.utils';
import { gatherSignals } from './occupancy-signals.utils';
import {
  HOLD_FACTOR,
  VISIBLE_AT,
  type HouseOccupancy,
  type Occupant,
  type OccupancySettings,
  type RoomOccupancy,
} from './occupancy.model';

export type OccupancyInput = {
  plan: Plan;
  states: Record<string, HAState>;
  areas: readonly HaArea[];
  entityArea: Record<string, string | null>;
  /** The presence feature's answer per person (usePresenceView). */
  resolutions: readonly Resolution[];
  settings: OccupancySettings;
  /** The moment to describe: the clock live, the cursor of a replay (ms). */
  now: number;
};

/** A named figure with the name taken off: same place, same confidence, nothing that says who. The id stays stable (so it can walk) but is not the entity. */
function anonymised(o: Occupant): Occupant {
  const { entity, name: _name, ...rest } = o;
  return {
    ...rest,
    id: `anon:p${hash32(entity ?? o.id).toString(36)}`,
    kind: 'unknown',
    source: 'room',
    evidence: [],
  };
}

/** Counts mode, and every person who opted out, lose their names. */
export function applyPrivacy(list: readonly Occupant[], s: OccupancySettings): Occupant[] {
  return list.map((o) =>
    o.kind === 'person' && (s.privacy === 'counts' || (o.entity && s.anonymous.includes(o.entity)))
      ? anonymised(o)
      : o,
  );
}

/** Rooms, then people, then privacy. Figures too faint to draw (below the visible level) are left out of `occupants`; `rooms` keeps every room's reading. */
export function computeOccupancy(i: OccupancyInput): HouseOccupancy {
  const signals = gatherSignals({
    plan: i.plan,
    states: i.states,
    areas: i.areas,
    entityArea: i.entityArea,
    now: i.now,
  });
  const hold = HOLD_FACTOR[i.settings.hold];
  const hosts = i.plan.rooms.filter((r) => !r.parent);
  const rooms = new Map<string, RoomOccupancy>(
    hosts.map((r) => [r.id, fuseRoom(r.id, signals.get(r.id), i.now, hold)]),
  );
  const names = new Map(hosts.map((r) => [r.id, r.name]));
  const people = assignPeople(i.resolutions, rooms, names, i.states, i.now);
  const occupants = applyPrivacy(people, i.settings).filter((o) => o.confidence >= VISIBLE_AT);
  return { rooms: [...rooms.values()], occupants };
}

// ---- words ---------------------------------------------------------------------------------------------------------------------------------

/** "3 min" since a moment, or undefined when it is not known (or in the future). */
export function sinceText(now: number, since: number | undefined): string | undefined {
  return since === undefined || since > now ? undefined : span(now - since);
}

/** One line of the list: "Anna: Kitchen, 3 min". Anonymous figures are "Someone". */
export function lineOf(o: Occupant, now: number): string {
  const who = o.kind === 'person' ? (o.name ?? 'Someone') : 'Someone';
  const faint = o.confidence < 0.5 ? ' (probably)' : '';
  const t = sinceText(now, o.since);
  return `${who}: ${o.roomName}${t ? `, ${t}` : ''}${faint}`;
}

/** Counts mode: "Kitchen: 2 people", one line per room that has anybody. */
export function countLines(list: readonly Occupant[]): string[] {
  const by = new Map<string, { name: string; n: number }>();
  for (const o of list) by.set(o.roomId, { name: o.roomName, n: (by.get(o.roomId)?.n ?? 0) + 1 });
  return [...by.values()].map((r) => `${r.name}: ${r.n === 1 ? '1 person' : `${r.n} people`}`);
}
