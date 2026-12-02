// Occupancy, step three: who is where. The person's own answer comes from the presence feature (a room sensor such as Bermuda or ESPresense, a fixed room, the last room seen,
// a default room: src/features/presence/domain/presence.utils.ts). Strong answers (a sensor or the owner's choice) stand. A person with only a weak answer is moved to the room the
// sensors say is occupied when that is unambiguous. Rooms that are occupied by more people than we can name get anonymous silhouettes. Every figure carries the evidence list
// that explains it. Pure.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Resolution } from '@/features/presence/domain/presence.utils';
import {
  OCCUPIED_AT,
  type Evidence,
  type Occupant,
  type OccupantSource,
  type RoomOccupancy,
} from './occupancy.model';
import { changedAt, nameOf } from './occupancy-signals.utils';

/** The most sure a person can be when only a motion sensor (not the person's own room sensor) puts them somewhere. */
const BINARY_SENSOR = 0.7;
const ROOM_SENSOR = 0.9;
const GUESS = 0.3;
/** One busy room must beat the next by this much for a lone unplaced person to be sent there. */
const CLEAR_LEAD = 0.15;

type Located = Resolution & { roomId: string; roomName: string };
const located = (r: Resolution): r is Located =>
  r.enabled && r.home && r.roomId !== undefined && r.roomName !== undefined;

function person(
  r: Located,
  confidence: number,
  source: OccupantSource,
  evidence: Evidence[],
  roomId = r.roomId,
  roomName = r.roomName,
): Occupant {
  return {
    id: r.entity,
    kind: 'person',
    entity: r.entity,
    name: r.name,
    roomId,
    roomName,
    confidence,
    source,
    evidence,
    since: evidence.find((e) => e.since !== undefined)?.since,
  };
}

/** The people at the room the sensors say is occupied, and anonymous figures for the rest of the people those sensors see. */
export function assignPeople(
  resolutions: readonly Resolution[],
  rooms: ReadonlyMap<string, RoomOccupancy>,
  roomNames: ReadonlyMap<string, string>,
  states: Record<string, HAState>,
  now: number,
): Occupant[] {
  const out: Occupant[] = [];
  const occupied = (id: string) => (rooms.get(id)?.confidence ?? 0) >= OCCUPIED_AT;
  const everybody = resolutions.filter(located).sort((a, b) => (a.entity < b.entity ? -1 : 1));
  const weak: Located[] = [];

  for (const r of everybody) {
    if (r.source === 'fixed') {
      out.push(
        person(r, 1, 'fixed', [{ text: `You chose ${r.roomName} for ${r.name}`, weight: 1 }]),
      );
    } else if (r.source === 'sensor' && r.sensor) {
      const st = states[r.sensor];
      const binary = r.sensor.startsWith('binary_sensor.');
      const weight = binary ? BINARY_SENSOR : ROOM_SENSOR;
      const verb = binary ? 'sees movement in' : 'says';
      out.push(
        person(r, weight, 'sensor', [
          {
            text: `${nameOf(r.sensor, st)} ${verb} ${r.roomName}`,
            entity: r.sensor,
            weight,
            since: changedAt(st, now),
          },
        ]),
      );
    } else weak.push(r);
  }

  // people with only a weak answer: stay where they were when that room still looks occupied
  const claimed = new Set(out.map((o) => o.roomId));
  const unplaced: Located[] = [];
  for (const r of weak) {
    const room = rooms.get(r.roomId);
    if (r.source === 'last' && room && occupied(r.roomId)) {
      claimed.add(r.roomId);
      out.push(
        person(r, Math.min(0.6, room.confidence), 'last', [
          {
            text: `Last seen in ${r.roomName}, and the sensors still see somebody there`,
            weight: room.confidence,
          },
          ...room.evidence.slice(0, 2),
        ]),
      );
    } else unplaced.push(r);
  }

  // ... or go to the one occupied room no named person is in
  const free = [...rooms.values()]
    .filter((r) => occupied(r.roomId) && !claimed.has(r.roomId))
    .sort((a, b) => b.confidence - a.confidence);
  const lone = unplaced.length === 1;
  const target =
    lone && free.length === 1
      ? free[0]
      : lone && free.length > 1 && free[0].confidence - free[1].confidence >= CLEAR_LEAD
        ? free[0]
        : undefined;
  for (const r of unplaced) {
    if (target) {
      const why = free.length === 1 ? 'the only occupied room' : 'the busiest room';
      out.push(
        person(
          r,
          Math.min(0.6, target.confidence),
          'fusion',
          [
            {
              text: `${r.name} is home with no room sensor, and ${roomNames.get(target.roomId) ?? 'a room'} is ${why}`,
              weight: target.confidence,
            },
            ...target.evidence.slice(0, 2),
          ],
          target.roomId,
          roomNames.get(target.roomId) ?? r.roomName,
        ),
      );
    } else {
      const why =
        r.source === 'last'
          ? `${r.name} is home with no new reading, so stays in ${r.roomName}, the last room seen`
          : `${r.name} is home but no sensor says where, so waits in ${r.roomName}`;
      out.push(
        person(r, GUESS, r.source === 'last' ? 'last' : 'default', [{ text: why, weight: GUESS }]),
      );
    }
  }

  // sensors that see more people than we can name: anonymous silhouettes
  for (const room of rooms.values()) {
    if (room.confidence < OCCUPIED_AT) continue;
    const named = out.filter((o) => o.roomId === room.roomId).length;
    for (let i = 0; i < room.count - named; i++)
      out.push({
        id: `anon:${room.roomId}:${i}`,
        kind: 'unknown',
        roomId: room.roomId,
        roomName: roomNames.get(room.roomId) ?? '',
        confidence: room.confidence,
        source: 'room',
        evidence: room.evidence,
        since: room.evidence.find((e) => e.since !== undefined)?.since,
      });
  }
  return out;
}
