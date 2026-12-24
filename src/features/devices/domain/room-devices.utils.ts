// Pure: the Home Assistant devices linked to a room, as plain-word rows grouped by type (src/features/devices/presentation/room-devices.tsx).
//
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  clothRow,
  curtainRigOf,
  LAYER_ROW,
  type CurtainLayer,
} from '@/features/appliances/domain/curtain.utils';
import { clothOf, layerOfRole } from '@/features/models/domain/cloth.model';
import { domainOf, isActive, TOGGLEABLE, type HAState } from './ha-state.model';
import { isOn, lightInfo } from './light.utils';
import { lightOf, roomItems } from '@/features/plans/domain/rooms.utils';
import { classifySensor } from './sensors.utils';
import { itemsIn, type Zone } from '@/features/plans/domain/room-isolate.utils';
import { rowWords } from '@/features/appliances/domain/wash-words.utils';
import { washdataOf, type WashKind } from '@/features/appliances/domain/washdata.utils';
import { washView } from '@/features/appliances/domain/wash-view.utils';
import type { Item, Plan, Room } from '@/features/plans/domain/plan.model';
import { gearName } from '@/features/racks/domain/rack-names.utils';
import { explicitRoomFans, hostRoom } from '@/features/plans/domain/room-fans.utils';

export const DEVICE_TYPES = [
  'lights',
  'switches',
  'climate',
  'media',
  'sensors',
  'security',
  'appliances',
] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];
export const TYPE_TITLE: Record<DeviceType, string> = {
  lights: 'Lights',
  switches: 'Switches',
  climate: 'Climate',
  media: 'Media',
  sensors: 'Sensors',
  security: 'Security',
  appliances: 'Appliances',
};

export type DeviceRow = {
  itemId: string;
  entity: string;
  name: string;
  type: DeviceType;
  state: string;
  value: string;
  on: boolean;
  toggleable: boolean;
  alert?: boolean;
  layer?: CurtainLayer;
  /** A WashData appliance: its kind, for the icon. */ wash?: WashKind;
  /** One of the room's fans (set on the room): a fan whatever its name says. Its `itemId` is `fan:<entity>` when no piece lists it. */
  roomFan?: true;
};
type DeviceGroup = { type: DeviceType; title: string; rows: DeviceRow[] };

const SECURITY_DOMAINS = ['camera', 'alarm_control_panel', 'lock', 'siren'];
const SENSOR_DOMAINS = ['sensor', 'binary_sensor'];
const CLIMATE_DOMAINS = ['climate', 'water_heater', 'humidifier'];

function typeOf(item: Item, entity: string, states: Record<string, HAState>): DeviceType {
  const d = domainOf(entity);
  if (lightOf(item, states) || (d === 'light' && entity === item.rack?.light?.entity))
    return 'lights';
  if (SECURITY_DOMAINS.includes(d) || CATALOG[item.kind]?.cat === 'Security') return 'security';
  if (SENSOR_DOMAINS.includes(d)) return 'sensors';
  if (CLIMATE_DOMAINS.includes(d)) return 'climate';
  if (d === 'media_player') return 'media';
  if (d === 'vacuum' || CATALOG[item.kind]?.cat === 'Appliances') return 'appliances';
  return TOGGLEABLE.includes(d) ? 'switches' : 'appliances';
}

/** "Unavailable", "On", "70%", "21.5°C", "Open" ... */
function valueOf(st: HAState | undefined, type: DeviceType): string {
  if (!st || st.state === 'unavailable' || st.state === 'unknown') return 'Unavailable';
  if (type === 'lights') {
    const info = lightInfo(st, '#ffffff');
    return info.on
      ? st.attributes.brightness != null
        ? `${Math.round(info.level * 100)}%`
        : 'On'
      : 'Off';
  }
  const unit = st.attributes.unit_of_measurement;
  const pos = st.attributes.current_position;
  if (domainOf(st.entity_id) === 'cover' && typeof pos === 'number')
    return pos >= 99.5 ? 'Open' : pos <= 0.5 ? 'Closed' : `${Math.round(pos)}% open`; // a blind or curtain at 60%
  const t = st.attributes.current_temperature;
  const text = unit
    ? `${st.state}${/^[°%]/.test(unit) ? '' : ' '}${unit}`
    : st.state[0].toUpperCase() + st.state.slice(1).replace(/_/g, ' ');
  return type === 'climate' && typeof t === 'number' ? `${text} · ${t}°` : text;
}

/** A WashData appliance (washing machine, dryer, dishwasher): "Washing - 32 min left" under Appliances, whichever of its entities the item links to. */
function washRow(item: Item, states: Record<string, HAState>, entity: string): DeviceRow | null {
  const dev = washdataOf(states, entity);
  if (!dev) return null;
  const v = washView(states, dev.base);
  return {
    itemId: item.id,
    entity,
    name: dev.name,
    type: 'appliances',
    state: v.state,
    value: rowWords(v),
    on: v.running,
    toggleable: false,
    wash: dev.kind,
    ...(v.phase === 'problem' ? { alert: true } : {}),
  };
}

const rowOf = (
  item: Item,
  states: Record<string, HAState>,
  entity = item.entity,
  layer?: CurtainLayer,
  tag = '',
): DeviceRow | null => {
  if (!entity) return null;
  const wash = washRow(item, states, entity);
  if (wash) return wash;
  const st = states[entity];
  const type = typeOf(item, entity, states);
  const sensor =
    type === 'sensors' || type === 'security'
      ? classifySensor(st ? { ...st, entity_id: entity } : undefined)
      : null;
  const unavailable = !st || st.state === 'unavailable' || st.state === 'unknown';
  return {
    itemId: item.id,
    entity,
    name: `${st?.attributes.friendly_name || CATALOG[item.kind]?.label || entity}${tag}`,
    type,
    state: st?.state ?? 'unavailable',
    value: sensor && !unavailable ? sensor.value : valueOf(st, type),
    on: isOn(st) || isActive(st),
    toggleable: TOGGLEABLE.includes(domainOf(entity)),
    ...(sensor?.alert && !unavailable ? { alert: true } : {}),
    ...(layer ? { layer } : {}),
  };
};

/** A rack's strip light is a device of the room the rack stands in: one row named after the rack ("Server cabinet light"), whatever the light's own name. */
function rackLightRow(item: Item, states: Record<string, HAState>): DeviceRow | null {
  const entity = item.rack?.light?.entity;
  if (!entity || entity === item.entity) return null;
  const row = rowOf(item, states, entity);
  if (!row) return null;
  return { ...row, name: `${gearName(item)} light` };
}

/** A window curtain with two layers lists both: "<name> (sheer)" and "<name> (sun-blocking)", each with its own entity. Any other piece is one row. */
function rowsOf(item: Item, states: Record<string, HAState>): DeviceRow[] {
  const def = CATALOG[item.kind];
  const rig = def ? curtainRigOf(def, item.kind, item.params) : null;
  if (!rig) return [rowOf(item, states), rackLightRow(item, states)].flatMap((r) => r ?? []);
  const blackout = item.params?.blackoutEntity;
  const model = def?.cloth ? clothOf(def.cloth, item.params) : null;
  if (model) {
    const layer = layerOfRole(model.role);
    const entity =
      layer === 'blackout' ? (typeof blackout === 'string' ? blackout : undefined) : item.entity;
    const tag = clothRow(model.role);
    const row = entity ? rowOf(item, states, entity, layer, tag && ` ${tag}`) : null; // no cover on this layer: no row (rowOf would fall back to the piece's entity)
    return row ? [row] : [];
  }
  const both = !!rig.sheer && !!rig.blackout;
  return [
    rig.sheer ? rowOf(item, states, item.entity, 'sheer', both ? ` ${LAYER_ROW.sheer}` : '') : null,
    rig.blackout
      ? rowOf(
          item,
          states,
          typeof blackout === 'string' ? blackout : undefined,
          'blackout',
          both ? ` ${LAYER_ROW.blackout}` : '',
        )
      : null,
  ].flatMap((r) => r ?? []);
}

/** Rows in type order, alerts first, then by name. */
export function groupRows(rows: DeviceRow[]): DeviceGroup[] {
  return DEVICE_TYPES.map((type) => ({
    type,
    title: TYPE_TITLE[type],
    rows: rows
      .filter((r) => r.type === type)
      .sort((a, b) => Number(!!b.alert) - Number(!!a.alert) || a.name.localeCompare(b.name)),
  })).filter((g) => g.rows.length);
}

/** The rows of the placed pieces, plus one row per fan set on the room(s) that no piece already lists; a piece on a room fan entity is marked too. */
function withRoomFans(
  rows: DeviceRow[],
  plan: Plan,
  states: Record<string, HAState>,
  hosts: Room[],
) {
  const fans = new Set(hosts.flatMap((h) => explicitRoomFans(plan, h)));
  const listed = new Set(rows.map((r) => r.entity));
  const extra = [...fans]
    .filter((entity) => !listed.has(entity))
    .map((entity): DeviceRow => {
      const st = states[entity];
      const pct = st?.attributes.percentage;
      const base = valueOf(st, 'switches');
      return {
        itemId: `fan:${entity}`,
        entity,
        name: st?.attributes.friendly_name || entity,
        type: 'switches',
        state: st?.state ?? 'unavailable',
        value:
          st?.state === 'on' && typeof pct === 'number' && pct > 0
            ? `${base}, ${Math.round(pct)}%`
            : base,
        on: isOn(st) || isActive(st),
        toggleable: true,
        roomFan: true,
      };
    });
  return [
    ...rows.map((r) => (fans.has(r.entity) ? { ...r, roomFan: true as const } : r)),
    ...extra,
  ];
}

export const deviceRows = (plan: Plan, states: Record<string, HAState>, room: Room): DeviceRow[] =>
  withRoomFans(
    roomItems(plan, room).flatMap((i) => rowsOf(i, states)),
    plan,
    states,
    [hostRoom(plan, room)],
  );

/** The linked devices standing in a Room mode footprint (open-plan neighbours included when the zone has them). */
export const zoneDeviceRows = (
  plan: Plan,
  states: Record<string, HAState>,
  zone: Zone,
): DeviceRow[] =>
  withRoomFans(
    itemsIn(plan, zone).flatMap((i) => rowsOf(i, states)),
    plan,
    states,
    plan.rooms.filter((r) => zone.hosts.includes(r.id)),
  );

/** The linked devices of a room (alcoves included), grouped by type. */
export const roomDevices = (
  plan: Plan,
  states: Record<string, HAState>,
  room: Room,
): DeviceGroup[] => groupRows(deviceRows(plan, states, room));

/** Case-insensitive substring over name + entity id + value; `type` null = all types. */
export function filterRows(rows: DeviceRow[], query: string, type: DeviceType | null): DeviceRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!type || r.type === type) &&
      (!q || `${r.name} ${r.entity} ${r.value}`.toLowerCase().includes(q)),
  );
}
