import {
  DEFAULT_LEVEL_HEIGHT,
  GROUND_ID,
  RAISED_FLOOR,
  findLevel,
  levelIdOf,
  levelsOf,
  nextElevation,
  newLevelId,
  onLevel,
} from '@/features/plans/domain/levels.utils';
import type {
  Building,
  BuildingEntry,
  BuildingType,
  Level,
  Plan,
  Roof,
} from '@/features/plans/domain/plan.model';
import { uid } from '@/core/utils/uid.utils';
import { withAutoVoids } from '@/features/plans/domain/voids.utils';
import { dropOrphanFlows } from '@/features/energy/domain/flows.utils';
import { unlinkedCopy } from '@/features/racks/domain/rack-consumers.utils';
import { regroupCopies } from '@/features/plans/domain/item-groups.utils';

// ---- levels and building ----

/** Allowed floor-to-floor heights (m). */
export const MIN_LEVEL_HEIGHT = 2.2;
export const MAX_LEVEL_HEIGHT = 4.5;
const clampLevelHeight = (h: number) =>
  Math.min(
    MAX_LEVEL_HEIGHT,
    Math.max(MIN_LEVEL_HEIGHT, Number.isFinite(h) ? h : DEFAULT_LEVEL_HEIGHT),
  );

/** The user's flat: first level of a building, a ground floor raised one metre above the ground. */
const defaultLevels = (): Level[] => [
  { id: GROUND_ID, name: 'Ground floor', elevation: RAISED_FLOOR, height: DEFAULT_LEVEL_HEIGHT },
];

/** A plan with a building and at least one level (plans saved before levels existed get an apartment on a raised ground floor). Same object when already complete. */
export function withDefaultLevels(plan: Plan): Plan {
  if (plan.building && plan.levels?.length) return plan;
  return {
    ...plan,
    building: plan.building ?? { type: 'apartment' },
    levels: plan.levels?.length ? plan.levels : defaultLevels(),
  };
}

export type NewLevel = { name?: string; elevation?: number; height?: number; copyFrom?: string };

const HA_ROOM_LINKS = {
  areas: undefined,
  tempEntity: undefined,
  humidityEntity: undefined,
  presenceEntities: undefined,
  powerEntities: undefined,
  fans: undefined,
} as const;

/**
 * Add a level (default: on top of the highest one). With `copyFrom` the new level starts as a copy of that level's walls, rooms,
 * openings and furniture with fresh ids; openings follow their copied wall, alcoves their copied parent. Home Assistant links are not
 * copied (a second storey must not drive the first one's lights).
 */
export function addLevelTo(
  plan: Plan,
  opts: NewLevel = {},
  newId: () => string = uid,
): { plan: Plan; id: string } {
  const base = withDefaultLevels(plan);
  const levels = levelsOf(base);
  const id = newLevelId(base);
  const src =
    opts.copyFrom && levels.some((l) => l.id === opts.copyFrom) ? opts.copyFrom : undefined;
  const level: Level = {
    id,
    name: opts.name?.trim() || `Level ${levels.length + 1}`,
    elevation:
      opts.elevation !== undefined && Number.isFinite(opts.elevation)
        ? opts.elevation
        : nextElevation(base),
    height: clampLevelHeight(
      opts.height ?? (src ? findLevel(base, src).height : DEFAULT_LEVEL_HEIGHT),
    ),
  };
  let { walls, openings, rooms, items } = base;
  if (src) {
    const from = onLevel(base, src);
    const wallIds = new Map(from.walls.map((w) => [w.id, newId()]));
    const roomIds = new Map(from.rooms.map((r) => [r.id, newId()]));
    walls = [
      ...walls,
      ...from.walls.map((w) => ({
        ...w,
        id: wallIds.get(w.id) ?? w.id,
        a: { ...w.a },
        b: { ...w.b },
        level: id,
      })),
    ];
    openings = [
      ...openings,
      ...from.openings.flatMap((o) => {
        const wallId = wallIds.get(o.wallId);
        return wallId === undefined
          ? []
          : [{ ...o, id: newId(), wallId, entity: undefined, level: id }];
      }),
    ];
    rooms = [
      ...rooms,
      ...from.rooms.map((r) => ({
        ...r,
        ...HA_ROOM_LINKS,
        id: roomIds.get(r.id) ?? r.id,
        parent: r.parent ? roomIds.get(r.parent) : undefined,
        level: id,
      })),
    ];
    const itemIds = new Map(from.items.map((i) => [i.id, newId()]));
    items = [
      ...items,
      ...regroupCopies(
        from.items.map((i) => ({
          ...unlinkedCopy(i, itemIds),
          id: itemIds.get(i.id) ?? i.id,
          entity: undefined,
          level: id,
        })),
      ),
    ];
  }
  const copied = src
    ? (base.voids ?? [])
        .filter((v) => !v.auto && levelIdOf(base, v) === src)
        .map((v) => ({ ...v, id: newId(), level: id }))
    : []; // stair holes are derived: the copied stairs make their own
  return {
    plan: withAutoVoids({
      ...base,
      levels: [...levels, level],
      walls,
      openings,
      rooms,
      items,
      ...(copied.length ? { voids: [...(base.voids ?? []), ...copied] } : {}),
    }),
    id,
  };
}

/** Remove a level and everything on it. The last level cannot be removed (the plan is returned unchanged). */
export function removeLevelFrom(plan: Plan, levelId: string): Plan {
  const base = withDefaultLevels(plan);
  const levels = levelsOf(base);
  if (levels.length <= 1 || !levels.some((l) => l.id === levelId)) return plan;
  const keep = <T extends { level?: string }>(list: T[]) =>
    list.filter((e) => levelIdOf(base, e) !== levelId);
  const walls = keep(base.walls);
  return withAutoVoids(
    dropOrphanFlows({
      ...base,
      levels: levels.filter((l) => l.id !== levelId),
      walls,
      openings: keep(base.openings).filter((o) => walls.some((w) => w.id === o.wallId)),
      rooms: keep(base.rooms),
      items: keep(base.items),
      ...(base.voids ? { voids: keep(base.voids) } : {}),
    }),
  );
}

/** Edit a level's name, elevation or height (height kept within 2.2 to 4.5 m, elevation finite). Unknown ids change nothing. */
export function updateLevelIn(
  plan: Plan,
  levelId: string,
  p: Partial<Pick<Level, 'name' | 'elevation' | 'height'>>,
): Plan {
  const base = withDefaultLevels(plan);
  if (!levelsOf(base).some((l) => l.id === levelId)) return plan;
  const clean: Partial<Level> = {};
  if (p.name !== undefined && p.name.trim()) clean.name = p.name;
  if (p.elevation !== undefined && Number.isFinite(p.elevation))
    clean.elevation = Math.round(p.elevation * 1000) / 1000;
  if (p.height !== undefined && Number.isFinite(p.height))
    clean.height = clampLevelHeight(p.height);
  return {
    ...base,
    levels: levelsOf(base).map((l) => (l.id === levelId ? { ...l, ...clean } : l)),
  };
}

export const setBuildingTypeIn = (plan: Plan, type: BuildingType): Plan => {
  const base = withDefaultLevels(plan);
  return base.building?.type === type
    ? base
    : { ...base, building: { ...(base.building as Building), type } };
};

/** Set the house's roof (a complete, already normalised Roof). Same plan object when nothing changes. */
export const setRoofIn = (plan: Plan, roof: Roof): Plan => {
  const base = withDefaultLevels(plan);
  const cur = base.building?.roof;
  if (cur && cur.type === roof.type && cur.pitch === roof.pitch && cur.overhang === roof.overhang)
    return plan;
  return { ...base, building: { ...(base.building as Building), roof } };
};

/** What the front door opens onto: the choice saved on the building, else the building shared hallway for an apartment and entrance steps for a house. Old "street" reads as "stairs". */
export const entryOf = (b?: Pick<Building, 'type' | 'entry'>): BuildingEntry =>
  b?.entry === 'street' ? 'stairs' : (b?.entry ?? (b?.type === 'house' ? 'stairs' : 'hallway'));

/** Choose how the front door is reached. Same plan object when it already is that. */
export const setEntryIn = (plan: Plan, entry: BuildingEntry): Plan => {
  const base = withDefaultLevels(plan);
  return entryOf(base.building) === entry
    ? plan
    : { ...base, building: { ...(base.building as Building), entry } };
};

/** Floors whose slabs overlap: [lower, upper] pairs where the upper level starts below the lower one's ceiling. */
export function overlappingLevels(levels: Level[]): [Level, Level][] {
  const s = [...levels].sort((a, b) => a.elevation - b.elevation);
  return s
    .slice(1)
    .flatMap((u, i) =>
      u.elevation < s[i].elevation + s[i].height - 1e-6 ? [[s[i], u] as [Level, Level]] : [],
    );
}

/** Top of the highest storey above the ground, bottom of the lowest below it (m). */
export function buildingExtent(levels: Level[]): { top: number; bottom: number; height: number } {
  const top = Math.max(0, ...levels.map((l) => l.elevation + l.height));
  const bottom = Math.min(0, ...levels.map((l) => l.elevation));
  return { top, bottom, height: top - bottom };
}
