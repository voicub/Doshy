// Building the plan from Home Assistant, and keeping it in step. `planSync` reads floors, areas, devices and entities and says what it would do (a preview, nothing changes);
// `applySync` does it as ONE new plan (one undo step). It only ever ADDS: levels from floors, rooms from areas (beside what is already drawn), a marker for each device in the
// room of its area. What the owner drew or edited is never overwritten, matched by entity and by area; what Home Assistant no longer has, or moved, is listed for a decision
// and never deleted. Run it again later and it only finds what is new. Pure.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { areaFanSuggestions } from '@/features/plans/domain/room-fans.utils';
import { addLevelTo } from '@/features/plan-editor/domain/plan-ops-levels.utils';
import { DEFAULT_LEVEL_HEIGHT, levelsOf, sortedLevels } from '@/features/plans/domain/levels.utils';
import type { Level, Plan } from '@/features/plans/domain/plan.model';
import { uid } from '@/core/utils/uid.utils';
import { candidates, roomOfCandidate } from './twin-diff-coverage.utils';
import { busyAreas } from './twin-diff-rooms.utils';
import { diffPlan } from './twin-diff.utils';
import { applyActions } from './twin-fixes.utils';
import type { Finding, FixAction } from './twin-finding.model';
import { buildContext } from './twin-index.utils';
import type { KindPick } from './twin-kinds.utils';
import { markSynced } from './twin-prefs.utils';
import { entityAreas, type HaFloor, type HaRegistry } from './twin-registry.model';
import { addAreaRooms } from './twin-sync-rooms.utils';
import { dayOf } from '@/features/maintenance/domain/maintenance-dates.utils';

export type SyncInput = {
  plan: Plan;
  states: Record<string, HAState>;
  registry: HaRegistry;
  now: number;
};

export const NEW_LEVEL = 'new';
export const SKIP = 'skip';

export type FloorRow = {
  floorId: string;
  name: string;
  /** What the sync suggests: an existing level id, or NEW_LEVEL. */
  suggest: string;
  why: 'linked' | 'name' | 'order' | 'new';
};
export type PinRow = { roomId: string; roomName: string; areaIds: string[]; areaNames: string[] };
export type AddRoomRow = { areaId: string; name: string; floorId: string | null; devices: number };
export type PlacementRow = {
  /** The device or entity key (the id of its `unplaced-entity` finding). */
  key: string;
  entity: string;
  name: string;
  label: string;
  areaId: string;
  areaName: string;
  /** An existing room, or absent when the room is one this sync adds. */
  roomId?: string;
  pick: KindPick;
  deviceId?: string;
};
export type SyncPlan = {
  floors: FloorRow[];
  pins: PinRow[];
  rooms: AddRoomRow[];
  placements: PlacementRow[];
  /** Things Home Assistant no longer has or moved, for the owner to decide. Never changed by the sync. */
  attention: Finding[];
  /** Areas with nothing in them, which get no room. */
  emptyAreas: number;
  /** Devices with no area, which cannot be put in a room. */
  noArea: number;
};
export type SyncChoice = {
  /** Floor id -> a level id, NEW_LEVEL or SKIP. */
  floorLevel: Record<string, string>;
  skipAreas: string[];
  skipDevices: string[];
  doors: boolean;
};

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Floors bottom to top by their level number; without level numbers (the template API does not give them) in the order Home Assistant lists them. */
export function floorsByLevel(registry: HaRegistry): HaFloor[] {
  if (registry.floors.some((f) => f.level === null)) return [...registry.floors];
  return [...registry.floors].sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
}

function floorRows(plan: Plan, registry: HaRegistry): FloorRow[] {
  const floors = floorsByLevel(registry);
  const levels = sortedLevels(plan);
  const taken = new Set<string>();
  const rows: FloorRow[] = floors.map((f) => {
    const linked = levels.find((l) => l.floor === f.id);
    if (linked) {
      taken.add(linked.id);
      return { floorId: f.id, name: f.name, suggest: linked.id, why: 'linked' as const };
    }
    return { floorId: f.id, name: f.name, suggest: NEW_LEVEL, why: 'new' as const };
  });
  for (const row of rows) {
    if (row.why !== 'new') continue;
    const byName = levels.find(
      (l) => !l.floor && !taken.has(l.id) && norm(l.name) === norm(row.name),
    );
    if (byName) {
      taken.add(byName.id);
      row.suggest = byName.id;
      row.why = 'name';
    }
  }
  const open = rows.filter((r) => r.why === 'new');
  const free = levels.filter((l) => !l.floor && !taken.has(l.id));
  if (open.length && open.length === free.length && rows.every((r) => r.why !== 'linked'))
    open.forEach((r, n) => {
      r.suggest = free[n].id;
      r.why = 'order';
    });
  return rows;
}

export function planSync(input: SyncInput): SyncPlan {
  const { plan, states, registry } = input;
  const ctx = buildContext({ ...input, today: dayOf(input.now) });
  const busy = busyAreas(ctx);
  const cands = candidates(ctx);
  const perArea = new Map<string, number>();
  for (const c of cands) if (c.areaId) perArea.set(c.areaId, (perArea.get(c.areaId) ?? 0) + 1);

  const pins: PinRow[] = [];
  for (const room of ctx.hostRooms) {
    if (room.areas !== undefined) continue;
    const ids = ctx.roomAreas.get(room.id) ?? [];
    if (ids.length)
      pins.push({
        roomId: room.id,
        roomName: room.name,
        areaIds: ids,
        areaNames: ids.map((id) => ctx.areaList.find((a) => a.id === id)?.name ?? id),
      });
  }
  const rooms: AddRoomRow[] = [];
  let emptyAreas = 0;
  for (const area of registry.areas) {
    if (ctx.areaRooms.has(area.id)) continue;
    const devices = perArea.get(area.id) ?? 0;
    if (!devices && !busy.has(area.id)) {
      emptyAreas++;
      continue;
    }
    rooms.push({ areaId: area.id, name: area.name, floorId: area.floorId, devices });
  }
  const adding = new Set(rooms.map((r) => r.areaId));
  const placements: PlacementRow[] = [];
  let noArea = 0;
  for (const c of cands) {
    if (!c.areaId) {
      noArea++;
      continue;
    }
    const room = roomOfCandidate(ctx, c);
    if (!room && !adding.has(c.areaId)) continue;
    placements.push({
      key: c.key,
      entity: c.entity,
      name: c.name,
      label: c.pick.label,
      areaId: c.areaId,
      areaName: ctx.areaList.find((a) => a.id === c.areaId)?.name ?? c.areaId,
      ...(room ? { roomId: room.id } : {}),
      pick: c.pick,
      ...(c.deviceId ? { deviceId: c.deviceId } : {}),
    });
  }
  const attention = diffPlan({ plan, states, registry, now: input.now }).findings.filter((f) =>
    ['missing-entity', 'disabled-entity', 'item-moved-area'].includes(f.kind),
  );
  return {
    floors: floorRows(plan, registry),
    pins,
    rooms,
    placements,
    attention,
    emptyAreas,
    noArea,
  };
}

/** Everything on, floors where the sync suggests, no doors between new rooms unless asked. */
export function defaultChoice(sync: SyncPlan): SyncChoice {
  return {
    floorLevel: Object.fromEntries(sync.floors.map((f) => [f.floorId, f.suggest])),
    skipAreas: [],
    skipDevices: [],
    doors: false,
  };
}

export type SyncResult = {
  plan: Plan;
  levels: number;
  rooms: number;
  pinned: number;
  placed: number;
};

function ensureLevels(
  plan: Plan,
  registry: HaRegistry,
  choice: SyncChoice,
  newId: () => string,
): { plan: Plan; levelOfFloor: Record<string, string>; added: number } {
  let next = plan;
  const levelOfFloor: Record<string, string> = {};
  let added = 0;
  const floors = floorsByLevel(registry);
  for (const f of floors) {
    const pick = choice.floorLevel[f.id] ?? SKIP;
    if (pick === SKIP) continue;
    if (pick === NEW_LEVEL) {
      const levels = levelsOf(next);
      const below = f.level !== null && f.level < 0;
      const elevation = below
        ? Math.min(...levels.map((l) => l.elevation)) - DEFAULT_LEVEL_HEIGHT
        : undefined;
      const made = addLevelTo(
        next,
        { name: f.name, ...(elevation !== undefined ? { elevation } : {}) },
        newId,
      );
      next = made.plan;
      levelOfFloor[f.id] = made.id;
      added++;
      next = setFloor(next, made.id, f.id);
    } else if (levelsOf(next).some((l) => l.id === pick)) {
      levelOfFloor[f.id] = pick;
      next = setFloor(next, pick, f.id);
    }
  }
  return { plan: next, levelOfFloor, added };
}

const setFloor = (plan: Plan, levelId: string, floorId: string): Plan => ({
  ...plan,
  levels: levelsOf(plan).map((l): Level =>
    l.id === levelId && !l.floor ? { ...l, floor: floorId } : l,
  ),
});

export function applySync(
  input: SyncInput,
  sync: SyncPlan,
  choice: SyncChoice,
  newId: () => string = uid,
): SyncResult {
  const { registry } = input;
  const lv = ensureLevels(input.plan, registry, choice, newId);
  let next = lv.plan;

  const pins = sync.pins.filter((p) =>
    next.rooms.some((r) => r.id === p.roomId && r.areas === undefined),
  );
  next = {
    ...next,
    rooms: next.rooms.map((r) => {
      const pin = pins.find((p) => p.roomId === r.id);
      return pin ? { ...r, areas: pin.areaIds } : r;
    }),
  };

  const skippedAreas = new Set(choice.skipAreas);
  const adding = sync.rooms.filter((r) => !skippedAreas.has(r.areaId));
  const levelOf: Record<string, string> = {};
  for (const r of adding) {
    const lvl = r.floorId ? lv.levelOfFloor[r.floorId] : undefined;
    if (lvl) levelOf[r.areaId] = lvl;
  }
  const devices = Object.fromEntries(adding.map((r) => [r.areaId, r.devices]));
  const made = addAreaRooms(
    next,
    registry,
    adding.map((r) => r.areaId),
    devices,
    newId,
    { levelOf, doors: choice.doors },
  );
  next = made.plan;

  const skippedDevices = new Set(choice.skipDevices);
  const actions: FixAction[] = [];
  let placed = 0;
  for (const p of sync.placements) {
    if (skippedDevices.has(p.key) || (skippedAreas.has(p.areaId) && !p.roomId)) continue;
    const roomId = p.roomId ?? made.roomOfArea[p.areaId];
    if (!roomId) continue;
    actions.push({
      type: 'place',
      placement: {
        entity: p.entity,
        pick: p.pick,
        roomId,
        ...(p.deviceId ? { deviceId: p.deviceId } : {}),
      },
    });
    placed++;
  }
  const skippedIds = [
    ...sync.placements
      .filter((p) => skippedDevices.has(p.key))
      .map((p) => `unplaced-entity:${p.key}`),
    ...sync.rooms.filter((r) => skippedAreas.has(r.areaId)).map((r) => `area-no-room:${r.areaId}`),
  ];
  if (skippedIds.length)
    actions.push({ type: 'ignore', ids: skippedIds, reason: 'Skipped when syncing' });
  next = applyActions(next, actions, { today: dayOf(input.now), newId });
  // The rooms this sync made get the fans of their area set (no piece is added); rooms that already existed are never touched.
  const areaOf = entityAreas(registry);
  const fanActions = Object.entries(made.roomOfArea).map(([area, roomId]): FixAction => ({
    type: 'set-room-fans',
    roomId,
    entities: areaFanSuggestions(input.states, (e) => areaOf.get(e), [area], []),
  }));
  next = applyActions(next, fanActions, { today: dayOf(input.now), newId });
  next = markSynced(next, new Date(input.now).toISOString());
  return {
    plan: next,
    levels: lv.added,
    rooms: Object.keys(made.roomOfArea).length,
    pinned: pins.length,
    placed,
  };
}
