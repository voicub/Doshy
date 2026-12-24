// Builders for the synthetic Home Assistant homes of the rack import tests: a device is rows of entities, and from a list of devices come the registry the way an admin token
// reads it, the area-only registry of a token that is not an admin, and the states (invented values, a unit and class where the id says what it measures).
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type {
  HaDevice,
  HaRegEntity,
  HaRegistry,
} from '@/features/twin-sync/domain/twin-registry.model';

export type Row = {
  id: string;
  /** The entity's own name (what Home Assistant appends to the device name); none for a tracker. */
  name?: string;
  category?: 'config' | 'diagnostic';
  /** Disabled in the registry: no state exists. */
  off?: boolean;
};
export type Dev = {
  id: string;
  name: string;
  maker?: string;
  model?: string;
  area?: string;
  platform: string;
  /** The id of the parent device (the node that runs a guest). */
  via?: string;
  rows: Row[];
};

export const r = (id: string, name?: string, category?: Row['category'], off?: boolean): Row => ({
  id,
  ...(name ? { name } : {}),
  ...(category ? { category } : {}),
  ...(off ? { off } : {}),
});
export const diag = (id: string, name?: string): Row => r(id, name, 'diagnostic');
export const cfg = (id: string, name: string): Row => r(id, name, 'config');
export const sfx = (rows: readonly Row[], n: string): Row[] =>
  rows.map((x) => ({ ...x, id: `${x.id}${n}` }));

export const AREAS = ['homelab', 'office', 'living_room'].map((id) => ({
  id,
  name: id === 'homelab' ? 'Homelab' : id === 'office' ? 'Office' : 'Living Room',
  floorId: null,
}));

const device = (d: Dev): HaDevice => ({
  id: d.id,
  name: d.name,
  areaId: d.area ?? null,
  ...(d.maker ? { manufacturer: d.maker } : {}),
  ...(d.model ? { model: d.model } : {}),
  ...(d.via ? { viaDeviceId: d.via } : {}),
  disabled: false,
});
const regEntity = (d: Dev, x: Row): HaRegEntity => ({
  id: x.id,
  deviceId: d.id,
  areaId: null,
  platform: d.platform,
  ...(x.name ? { name: x.name } : {}),
  disabled: !!x.off,
  hidden: false,
  category: x.category ?? null,
});

/** Synthetic attributes: a unit and class where the id says what it measures; the values are invented. */
function attrsOf(d: Dev, x: Row): HAState['attributes'] {
  const name = x.name && x.name !== d.name ? `${d.name} ${x.name}` : d.name;
  const id = x.id;
  if (id.startsWith('sensor.') && /temp/.test(id))
    return { friendly_name: name, unit_of_measurement: '°C', device_class: 'temperature' };
  if (
    id.startsWith('sensor.') &&
    /(utilization|percentage|cpu_usage|disk_usage|ram_usage)/.test(id) &&
    !/max/.test(id)
  )
    return { friendly_name: name, unit_of_measurement: '%' };
  if (id.startsWith('sensor.') && /_level$/.test(id))
    return { friendly_name: name, unit_of_measurement: '%' };
  if (id.startsWith('light.')) return { friendly_name: name, supported_color_modes: ['rgb'] };
  return { friendly_name: name };
}
const stateOf = (id: string): string =>
  id.startsWith('sensor.')
    ? /_(state|status)(_\d)?$/.test(id)
      ? 'online'
      : '42'
    : id.startsWith('device_tracker.')
      ? 'home'
      : 'on';

export const registryOf = (devices: readonly Dev[]): HaRegistry => ({
  source: 'websocket',
  floors: [],
  areas: AREAS,
  devices: devices.map(device),
  entities: devices.flatMap((d) => d.rows.map((x) => regEntity(d, x))),
});

export const statesOf = (devices: readonly Dev[]): HAState[] =>
  devices.flatMap((d) =>
    d.rows
      .filter((x) => !x.off)
      .map((x): HAState => ({ entity_id: x.id, state: stateOf(x.id), attributes: attrsOf(d, x) })),
  );

/** The same home through a token that cannot read the device registry: only entities that sit in an area, no device, maker, model or platform. */
export const templateOf = (devices: readonly Dev[]): HaRegistry => ({
  source: 'template',
  floors: [],
  areas: AREAS,
  devices: [],
  entities: devices.flatMap((d) =>
    (d.area ? d.rows : []).map((x): HaRegEntity => ({
      id: x.id,
      deviceId: null,
      areaId: d.area ?? null,
      disabled: false,
      hidden: false,
      category: null,
    })),
  ),
});
