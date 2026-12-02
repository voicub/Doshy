// What else belongs to a room besides its sensors: its thermostat (a climate entity), the windows and doors that face outside, the outdoor temperature entity, and where the
// house stands on Earth (for the sun). Pure: no React, no store.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { roomAreaIds } from '@/features/devices/domain/ha-areas.utils';
import { roomGroup } from '@/features/plan-editor/domain/plan-ops-scope.utils';
import { DEFAULT_PLACE, type Place } from '@/features/daylight/domain/daylight.utils';
import { HOUSE } from '@/features/live/domain/live.utils';
import { heatGroups, groupAt } from '@/features/live/domain/heatmap.utils';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';
import { siteCenter } from '@/features/site/domain/geo.utils';
import { siteOf } from '@/features/site/domain/site.model';
import { leakOpenings, type LeakOpening } from './leak.utils';
import type { AreaCtx } from './room-sensors.utils';

const domain = (id: string) => id.split('.')[0];

/** Thermostats of a room: climate entities placed inside it, else the ones Home Assistant files under its area. */
export function climateOf(
  plan: Plan,
  states: Record<string, HAState>,
  room: Room,
  area?: AreaCtx,
): string[] {
  const group = roomGroup(plan, room);
  const level = levelIdOf(plan, room);
  const g = [{ room, rects: [...group] }];
  const placed = plan.items
    .filter(
      (it) =>
        it.entity &&
        domain(it.entity) === 'climate' &&
        states[it.entity] &&
        levelIdOf(plan, it) === level &&
        groupAt(g, it.x, it.y) >= 0,
    )
    .map((it) => it.entity as string);
  if (placed.length || !area) return [...new Set(placed)];
  const ids = new Set(roomAreaIds(plan, room, area.areas));
  return Object.keys(states).filter(
    (e) => domain(e) === 'climate' && ids.has(area.entityArea[e] ?? ''),
  );
}

/** The outdoor temperature: the house's own sensor, else any temperature sensor named outside or outdoor, else a weather entity (read through its `temperature` attribute: the key `weather.x|temperature`). */
export function outdoorTempEntity(states: Record<string, HAState>): string | undefined {
  if (states[HOUSE.outsideTemp]) return HOUSE.outsideTemp;
  const named = Object.values(states).find(
    (s) =>
      domain(s.entity_id) === 'sensor' &&
      s.attributes.device_class === 'temperature' &&
      /outside|outdoor|exterior/.test(s.entity_id),
  );
  if (named) return named.entity_id;
  const weather = Object.keys(states).find((e) => domain(e) === 'weather');
  return weather ? `${weather}|temperature` : undefined;
}

/** The windows and doors of a room that face the outside and have a contact sensor or cover. */
export function windowsOf(plan: Plan, roomId: string): LeakOpening[] {
  return leakOpenings(plan).filter((o) => o.roomId === roomId);
}

/** Where the house stands: the plan's surroundings position, else Home Assistant's home zone, else the same default the live sky uses. */
export function placeOf(plan: Plan, states: Record<string, HAState>): Place {
  const c = siteCenter(siteOf(plan.site), { 'zone.home': states['zone.home'] });
  return c ? { lat: c.lat, lon: c.lon } : DEFAULT_PLACE;
}

/** The indoor rooms a thermal view can be about (alcoves fold into their parent), in plan order: id and name. */
export function indoorRooms(plan: Plan): { id: string; name: string; level: string }[] {
  const out: { id: string; name: string; level: string }[] = [];
  for (const lv of new Set(plan.rooms.map((r) => levelIdOf(plan, r))))
    for (const g of heatGroups(plan.rooms.filter((r) => levelIdOf(plan, r) === lv)))
      out.push({ id: g.room.id, name: g.room.name, level: lv });
  return out;
}

/** The outdoor temperature right now in degrees Celsius, or undefined when there is no usable reading. */
export function outdoorNow(states: Record<string, HAState>): number | undefined {
  const key = outdoorTempEntity(states);
  if (!key) return undefined;
  const [id, attr] = key.split('|');
  const st = states[id];
  if (!st) return undefined;
  const raw = attr ? (attr === 'temperature' ? st.attributes.temperature : undefined) : st.state;
  const v =
    typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  const fahrenheit = ['°F', 'F'].includes(
    st.attributes.unit_of_measurement ?? st.attributes.temperature_unit ?? '',
  );
  const c = fahrenheit ? ((v - 32) * 5) / 9 : v;
  return Number.isFinite(c) && c > -60 && c < 60 ? c : undefined;
}
