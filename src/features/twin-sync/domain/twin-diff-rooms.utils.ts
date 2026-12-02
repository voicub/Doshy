// Rooms against Home Assistant areas: a room that stands for no area (so none of its devices show up there), and an area with devices but no room. Pure.
import type { Finding, Fix } from './twin-finding.model';
import { isIndoorRoom, similarity, type TwinContext } from './twin-index.utils';

const SUGGESTIONS = 3;
const MIN_NAME_MATCH = 0.3;

/** Registered areas with at least one entity Home Assistant reports a state for, and how many. */
export function busyAreas(ctx: TwinContext): Map<string, number> {
  const count = new Map<string, number>();
  for (const [entity, area] of ctx.entityArea) {
    if (!area || !ctx.states[entity]) continue;
    count.set(area, (count.get(area) ?? 0) + 1);
  }
  return count;
}

export function roomFindings(ctx: TwinContext): {
  findings: Finding[];
  rooms: number;
  areas: number;
} {
  const findings: Finding[] = [];
  const busy = busyAreas(ctx);
  const claimed = new Set([...ctx.areaRooms.keys()]);
  const haveAreas = ctx.registry.areas.length > 0;
  const indoor = ctx.hostRooms.filter(isIndoorRoom);
  if (haveAreas) {
    for (const room of indoor) {
      if ((ctx.roomAreas.get(room.id) ?? []).length) continue;
      const stale = (room.areas ?? []).length > 0;
      const free = ctx.registry.areas.filter((a) => !claimed.has(a.id));
      const ranked = free
        .map((a) => ({ a, s: similarity(room.name, a.name) }))
        .sort((x, y) => y.s - x.s || x.a.name.localeCompare(y.a.name));
      // Few areas left unclaimed: offer them all. Otherwise only the ones whose name looks like the room's.
      const offered =
        free.length <= SUGGESTIONS ? ranked : ranked.filter((x) => x.s >= MIN_NAME_MATCH);
      const fixes: Fix[] = offered.slice(0, SUGGESTIONS).map(({ a }, n) => ({
        id: `link-${n}`,
        label: `Link to ${a.name}`,
        action: { type: 'link-area', roomId: room.id, areaId: a.id },
      }));
      findings.push({
        id: `room-no-area:${room.id}`,
        kind: 'room-no-area',
        severity: 'warning',
        category: 'rooms',
        title: `${room.name} is not linked to an area`,
        detail: stale
          ? 'The area it was linked to is gone from Home Assistant, so its devices do not show here.'
          : 'Link it to a Home Assistant area and the devices of that area belong to this room.',
        roomId: room.id,
        roomName: room.name,
        fixes,
      });
    }
    for (const area of ctx.registry.areas) {
      if (claimed.has(area.id) || !busy.has(area.id)) continue;
      const n = busy.get(area.id) ?? 0;
      findings.push({
        id: `area-no-room:${area.id}`,
        kind: 'area-no-room',
        severity: 'note',
        category: 'rooms',
        title: `${area.name} has no room on the plan`,
        detail: `Home Assistant has ${n} ${n === 1 ? 'entity' : 'entities'} there.`,
        areaId: area.id,
        fixes: [
          {
            id: 'add-room',
            label: `Add a room for ${area.name}`,
            action: { type: 'add-room', areaId: area.id },
          },
        ],
      });
    }
  }
  const areasWithStuff = [...busy.keys()].filter((id) => ctx.areaIds.has(id)).length;
  return { findings, rooms: haveAreas ? indoor.length : 0, areas: haveAreas ? areasWithStuff : 0 };
}
