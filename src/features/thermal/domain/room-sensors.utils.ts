// Which entities describe a room for each metric. Order of trust: what the owner set on the room (the room's own fields, `room.sensors`), then sensors placed on the plan
// inside the room, then sensors Home Assistant files under the room's area. Temperature, humidity, CO2, light and noise use ONE sensor (the first that qualifies);
// occupancy and power use all of them (any presence sensor on means occupied, power adds up). Pure: no React, no store.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { HaArea } from '@/features/devices/domain/ha-areas.utils';
import { roomAreaIds } from '@/features/devices/domain/ha-areas.utils';
import { roomGroup } from '@/features/plan-editor/domain/plan-ops-scope.utils';
import {
  heatGroups,
  groupAt,
  isHeatSensor,
  type HeatMetric,
} from '@/features/live/domain/heatmap.utils';
import { DEVICE_INTERNAL } from '@/features/live/domain/live.utils';
import { levelIdOf, sortedLevels } from '@/features/plans/domain/levels.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';
import type { ThermalMetric } from './thermal.model';

export type PickSource = 'set' | 'placed' | 'area';
export type RoomPick = { ids: string[]; source: PickSource };
export type RoomPicks = Partial<Record<ThermalMetric, RoomPick>>;
export type AreaCtx = { entityArea: Record<string, string | null>; areas: HaArea[] };

const PRESENCE_CLASSES: Record<string, true> = { occupancy: true, motion: true, presence: true };
const MANY: Record<ThermalMetric, boolean> = {
  temperature: false,
  humidity: false,
  co2: false,
  light: false,
  noise: false,
  occupancy: true,
  power: true,
};

const domain = (id: string) => id.split('.')[0];

/** Does this entity describe `metric` for a room (class and unit; the value is ignored, an unavailable sensor still qualifies)? */
export function fitsMetric(st: HAState | undefined, metric: ThermalMetric): boolean {
  if (!st) return false;
  if (metric === 'occupancy')
    return (
      domain(st.entity_id) === 'binary_sensor' &&
      PRESENCE_CLASSES[st.attributes.device_class ?? ''] === true
    );
  if (metric === 'power')
    return (
      domain(st.entity_id) === 'sensor' &&
      st.attributes.device_class === 'power' &&
      ['W', 'kW', ''].includes(st.attributes.unit_of_measurement ?? '') &&
      !DEVICE_INTERNAL.test(st.entity_id)
    );
  return isHeatSensor(st, metric);
}

function explicitIds(group: readonly Room[], metric: ThermalMetric): string[] {
  const out: string[] = [];
  for (const r of group) {
    switch (metric) {
      case 'temperature':
        if (r.tempEntity) out.push(r.tempEntity);
        break;
      case 'humidity':
        if (r.humidityEntity) out.push(r.humidityEntity);
        break;
      case 'occupancy':
        out.push(...(r.presenceEntities ?? []));
        break;
      case 'power':
        out.push(...(r.powerEntities ?? []));
        break;
      default:
        if (r.sensors?.[metric]) out.push(r.sensors[metric]);
    }
  }
  return [...new Set(out)];
}

function placedIds(
  plan: Plan,
  states: Record<string, HAState>,
  room: Room,
  group: readonly Room[],
): Record<ThermalMetric, string[]> {
  const out: Record<ThermalMetric, string[]> = {
    temperature: [],
    humidity: [],
    co2: [],
    light: [],
    noise: [],
    occupancy: [],
    power: [],
  };
  const level = levelIdOf(plan, room);
  const g = [{ room, rects: [...group] }];
  for (const it of plan.items) {
    if (!it.entity || levelIdOf(plan, it) !== level || groupAt(g, it.x, it.y) < 0) continue;
    for (const m of Object.keys(out) as ThermalMetric[])
      if (fitsMetric(states[it.entity], m) && !out[m].includes(it.entity)) out[m].push(it.entity);
  }
  return out;
}

/** The sensors of every indoor room (alcoves fold into their parent), keyed by room id. A metric with no sensor at all is absent. */
export function roomPicks(
  plan: Plan,
  states: Record<string, HAState>,
  area?: AreaCtx,
): Record<string, RoomPicks> {
  const indoor = new Set(
    sortedLevels(plan).flatMap((l) =>
      heatGroups(plan.rooms.filter((r) => levelIdOf(plan, r) === l.id)).map((g) => g.room.id),
    ),
  );
  let areaIds: Record<string, string[]> | undefined;
  const byArea = (room: Room, metric: ThermalMetric): string[] => {
    if (!area) return [];
    areaIds ??= {};
    const ids = (areaIds[room.id] ??= []);
    if (!ids.length) {
      const set = new Set(roomAreaIds(plan, room, area.areas));
      for (const [e, a] of Object.entries(area.entityArea))
        if (a != null && set.has(a) && states[e]) ids.push(e);
    }
    return ids.filter((e) => fitsMetric(states[e], metric));
  };
  const out: Record<string, RoomPicks> = {};
  for (const room of plan.rooms) {
    if (room.parent || !indoor.has(room.id)) continue;
    const group = roomGroup(plan, room);
    const placed = placedIds(plan, states, room, group);
    const picks: RoomPicks = {};
    for (const m of Object.keys(MANY) as ThermalMetric[]) {
      const set = explicitIds(group, m);
      const found: RoomPick | null = set.length
        ? { ids: set, source: 'set' }
        : placed[m].length
          ? { ids: placed[m], source: 'placed' }
          : (() => {
              const a = byArea(room, m);
              return a.length ? { ids: a, source: 'area' as const } : null;
            })();
      if (found) picks[m] = { ...found, ids: MANY[m] ? found.ids : found.ids.slice(0, 1) };
    }
    out[room.id] = picks;
  }
  return out;
}

/** Every entity the picks name for one metric, unique (what to ask the history for). */
export function entitiesOfMetric(
  picks: Record<string, RoomPicks>,
  metric: ThermalMetric,
): string[] {
  return [...new Set(Object.values(picks).flatMap((p) => p[metric]?.ids ?? []))];
}

export const isHeat = (m: ThermalMetric): m is HeatMetric => m !== 'occupancy' && m !== 'power';
