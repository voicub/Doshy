// Making rooms from Home Assistant areas: which level each goes on, how big it is, packed side by side with shared walls, closed with walls, optionally joined by doors.
// The rooms are added beside what is already on the level and never touch it. Pure.
import { createRoomWalls } from '@/features/plan-editor/domain/plan-ops-room-shape.utils';
import { FLOOR_COLORS } from '@/features/plans/domain/floor-colors.utils';
import { levelIdOf, levelsOf } from '@/features/plans/domain/levels.utils';
import { OPENING_DEFAULTS, projectOnWall } from '@/features/plans/domain/geometry.utils';
import type { FloorKind, Opening, Plan, Room } from '@/features/plans/domain/plan.model';
import { uid } from '@/core/utils/uid.utils';
import {
  areaFor,
  blockOrigin,
  doorEdges,
  packRooms,
  sharedEdges,
  type Rect,
} from './twin-layout.utils';
import type { HaRegistry } from './twin-registry.model';

export type AddRoomsOptions = {
  /** Area id -> the level to put it on, from the sync's floor mapping. Without an entry: the level linked to the area's floor, else the first level. */
  levelOf?: Record<string, string>;
  /** Join neighbouring new rooms with doors. */
  doors?: boolean;
};

const FLOOR_BY_NAME: readonly (readonly [RegExp, FloorKind])[] = [
  [/bath|bad\b|wc|toilet|shower|kitchen|kueche|laundry|utility|hwr/i, 'tile'],
  [/garage|cellar|basement|keller/i, 'concrete'],
];
const floorFor = (name: string): FloorKind =>
  FLOOR_BY_NAME.find(([re]) => re.test(name))?.[1] ?? 'wood';

const DOOR_WALL_TOL = 0.2;
const DOOR_MARGIN = 0.4;

/** Doors for the shared edges of one packed block (rooms already in the plan, with their walls). */
function doorsFor(
  plan: Plan,
  rects: readonly Rect[],
  origin: { x: number; y: number },
  level: string,
  newId: () => string,
): Opening[] {
  const absolute = rects.map((r) => ({ ...r, x: r.x + origin.x, y: r.y + origin.y }));
  const out: Opening[] = [];
  for (const e of doorEdges(sharedEdges(absolute))) {
    const mid = (e.from + e.to) / 2;
    const p = e.axis === 'x' ? { x: mid, y: e.at } : { x: e.at, y: mid };
    let best: { id: string; t: number; dist: number } | undefined;
    for (const w of plan.walls) {
      if (levelIdOf(plan, w) !== level) continue;
      const hit = projectOnWall(w, p);
      if (hit.dist <= DOOR_WALL_TOL && (!best || hit.dist < best.dist))
        best = { id: w.id, t: hit.t, dist: hit.dist };
    }
    if (!best) continue;
    out.push({
      id: newId(),
      wallId: best.id,
      t: best.t,
      width: Math.min(OPENING_DEFAULTS.door.width, e.to - e.from - DOOR_MARGIN),
      type: 'door',
      sill: OPENING_DEFAULTS.door.sill,
      height: OPENING_DEFAULTS.door.height,
      ...(level === levelsOf(plan)[0].id ? {} : { level }),
    });
  }
  return out;
}

/** The level an area's room goes on. */
export function levelForArea(
  plan: Plan,
  registry: HaRegistry,
  areaId: string,
  levelOf: Record<string, string> = {},
): string {
  const given = levelOf[areaId];
  if (given && levelsOf(plan).some((l) => l.id === given)) return given;
  const floor = registry.areas.find((a) => a.id === areaId)?.floorId;
  const linked = floor ? levelsOf(plan).find((l) => l.floor === floor) : undefined;
  return (linked ?? levelsOf(plan)[0]).id;
}

/**
 * Adds a room for each area (ids unknown to the registry are skipped). Returns the plan and which room each area got. Rooms of one level are packed as one block beside
 * the level's existing rooms; their sizes follow `areaDevices` (devices per area).
 */
export function addAreaRooms(
  plan: Plan,
  registry: HaRegistry,
  areaIds: readonly string[],
  areaDevices: Record<string, number>,
  newId: () => string = uid,
  opts: AddRoomsOptions = {},
): { plan: Plan; roomOfArea: Record<string, string> } {
  const first = levelsOf(plan)[0].id;
  const wanted = [...new Set(areaIds)].flatMap((id) => {
    const area = registry.areas.find((a) => a.id === id);
    return area ? [{ area, level: levelForArea(plan, registry, id, opts.levelOf) }] : [];
  });
  const roomOfArea: Record<string, string> = {};
  let next = plan;
  const levels = [...new Set(wanted.map((w) => w.level))];
  for (const level of levels) {
    const group = wanted.filter((w) => w.level === level);
    const { rects } = packRooms(
      group.map((w) => ({ key: w.area.id, area: areaFor(areaDevices[w.area.id] ?? 0) })),
    );
    const origin = blockOrigin(next, level);
    const rooms: Room[] = rects.map((r) => {
      const area = group.find((g) => g.area.id === r.key)?.area;
      const name = area?.name ?? r.key;
      const floor = floorFor(name);
      const id = newId();
      roomOfArea[r.key] = id;
      return {
        id,
        name,
        x: Math.round((origin.x + r.x) * 10) / 10,
        y: Math.round((origin.y + r.y) * 10) / 10,
        w: r.w,
        h: r.h,
        color: FLOOR_COLORS[floor],
        floor,
        areas: [r.key],
        ...(level === first ? {} : { level }),
      };
    });
    next = { ...next, rooms: [...next.rooms, ...rooms] };
    for (const r of rooms) next = createRoomWalls(next, r.id, newId);
    if (opts.doors)
      next = {
        ...next,
        openings: [...next.openings, ...doorsFor(next, rects, origin, level, newId)],
      };
  }
  return { plan: next, roomOfArea };
}
