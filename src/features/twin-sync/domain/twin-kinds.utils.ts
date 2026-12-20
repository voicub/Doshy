// Which piece of the catalog stands for a Home Assistant entity on the plan, and where in the room it belongs. A table, not a guess: every kind named here exists in the
// catalog (test/features/twin-sync/domain/twin-kinds.utils.test.ts checks it). No kind is invented. Pure.
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { domainOf, type HAState } from '@/features/devices/domain/ha-state.model';
import { classifyEntity } from '@/features/devices/domain/entity-class.utils';
import type { HaRegEntity } from './twin-registry.model';

/** `item`: a catalog piece with the entity linked. `contact`: a door or window opening takes the entity (an open/closed sensor or a cover). `temp`, `humidity`: the room's chip. */
export type Role = 'item' | 'contact' | 'temp' | 'humidity';
/** Which wall kind of opening a `contact` entity belongs to. */
export type ContactOn = 'door' | 'window' | 'any';

export type KindPick = {
  entity: string;
  /** The catalog kind used when the entity becomes a piece of furniture (also the fallback of a `contact` or room role that finds no free spot). */
  kind: string;
  role: Role;
  contactOn?: ContactOn;
  /** Lower is more worth a marker: a device with several entities gets the best one. */
  priority: number;
  /** A word for lists: "light", "motion sensor". */
  label: string;
};

const NAME_LIGHTS: readonly (readonly [RegExp, string])[] = [
  [/floor|stehlampe|standing/i, 'floor_lamp'],
  [/strip|led.?band|stripe/i, 'dc_led_strip_2m'],
  [/table|desk|bedside|nightstand|nachttisch|tischlampe/i, 'dc_lamp_table_classic'],
  [/sconce|wall.?light|wandlampe/i, 'dc_sconce_classic'],
  [/pendant|chandelier|haenge|hang/i, 'dc_ceiling_pendant_globe_30'],
  [/spot|track|schiene/i, 'dc_ceiling_track_2'],
];

const lightKind = (name: string): string =>
  NAME_LIGHTS.find(([re]) => re.test(name))?.[1] ?? 'ceiling_light';

/** The kind a fan that is only a switch is drawn as: a ceiling fan when its name says so, else the small round extractor (the usual "Fan" gang of a bathroom wall switch). */
export const fanKindOf = (name: string): string =>
  /ceiling|decke/i.test(name) ? 'ap_ceiling_fan' : 'ap_extractor_fan';

const BINARY: Record<
  string,
  { kind: string; priority: number; label: string; contact?: ContactOn }
> = {
  motion: { kind: 'sn_pir_wall', priority: 84, label: 'motion sensor' },
  occupancy: { kind: 'sn_pir_wall', priority: 84, label: 'occupancy sensor' },
  presence: { kind: 'sn_presence_wall', priority: 83, label: 'presence sensor' },
  door: { kind: 'sn_contact', priority: 86, label: 'door contact', contact: 'door' },
  garage_door: {
    kind: 'sn_garage_tilt',
    priority: 86,
    label: 'garage door sensor',
    contact: 'door',
  },
  window: { kind: 'sn_contact', priority: 86, label: 'window contact', contact: 'window' },
  opening: { kind: 'sn_contact', priority: 87, label: 'contact sensor', contact: 'any' },
  smoke: { kind: 'sn_ceiling_smoke', priority: 82, label: 'smoke detector' },
  carbon_monoxide: { kind: 'sn_ceiling_co', priority: 82, label: 'CO detector' },
  gas: { kind: 'sn_gas', priority: 82, label: 'gas detector' },
  moisture: { kind: 'sn_leak_puck', priority: 81, label: 'leak sensor' },
  vibration: { kind: 'sn_vibration', priority: 88, label: 'vibration sensor' },
  lock: { kind: 'sn_lock', priority: 85, label: 'lock' },
};

const SENSOR: Record<string, { kind: string; role: Role; priority: number; label: string }> = {
  temperature: { kind: 'sn_temp_aqara', role: 'temp', priority: 90, label: 'temperature sensor' },
  humidity: { kind: 'sn_temp_aqara', role: 'humidity', priority: 91, label: 'humidity sensor' },
  illuminance: { kind: 'sn_lux', role: 'item', priority: 92, label: 'light sensor' },
  co2: { kind: 'sn_air_desk', role: 'item', priority: 92, label: 'air quality sensor' },
  volatile_organic_compounds: {
    kind: 'sn_air_desk',
    role: 'item',
    priority: 93,
    label: 'air quality sensor',
  },
  pm25: { kind: 'sn_air_desk', role: 'item', priority: 93, label: 'air quality sensor' },
  sound_pressure: { kind: 'sn_noise', role: 'item', priority: 93, label: 'noise sensor' },
  pressure: { kind: 'sn_barometer', role: 'item', priority: 95, label: 'pressure sensor' },
};

const COVER_WINDOW = ['window', 'shutter', 'blind', 'curtain', 'awning', 'shade', 'damper'];
const COVER_DOOR = ['garage', 'gate', 'door'];

/** The domains that never get a marker: automations, helpers, people, the weather, update and config entities, buttons and numbers. */
export const NOT_PLACEABLE = [
  'automation',
  'script',
  'scene',
  'input_boolean',
  'input_number',
  'input_select',
  'input_text',
  'input_datetime',
  'input_button',
  'person',
  'zone',
  'sun',
  'weather',
  'update',
  'button',
  'number',
  'select',
  'text',
  'event',
  'tts',
  'stt',
  'conversation',
  'todo',
  'calendar',
  'device_tracker',
  'image',
  'notify',
  'time',
  'date',
  'datetime',
  'counter',
  'timer',
  'schedule',
  'group',
  'persistent_notification',
  'ai_task',
  'assist_satellite',
  'wake_word',
];

/**
 * What the entity is on a plan, or null when it is not a thing you would put on one (a helper, a diagnostic reading, a battery level, the weather).
 * `reg` is the entity's registry row when known: its device class and its category (config and diagnostic entities are skipped, a disabled or hidden one too).
 */
export function pickFor(state: HAState, reg?: HaRegEntity): KindPick | null {
  const entity = state.entity_id;
  const domain = domainOf(entity);
  if (NOT_PLACEABLE.includes(domain)) return null;
  if (reg && (reg.disabled || reg.hidden || reg.category)) return null;
  const cls = (state.attributes.device_class ?? reg?.deviceClass ?? '').toLowerCase();
  const name = `${state.attributes.friendly_name ?? ''} ${entity}`.toLowerCase();
  const item = (kind: string, priority: number, label: string): KindPick => ({
    entity,
    kind,
    role: 'item',
    priority,
    label,
  });
  switch (domain) {
    case 'light':
      return item(lightKind(name), 10, 'light');
    case 'climate':
      return item('ap_thermostat_square', 20, 'thermostat');
    case 'cover': {
      if (
        COVER_DOOR.some((w) => cls.includes(w) || name.includes(w)) &&
        !COVER_WINDOW.includes(cls)
      )
        return {
          ...item('sn_garage_tilt', 30, 'door or gate'),
          role: 'contact',
          contactOn: 'door',
        };
      return { ...item('curtain', 30, 'blind or cover'), role: 'contact', contactOn: 'window' };
    }
    case 'media_player':
      if (cls === 'tv' || /\btv\b|television|fernseher/.test(name))
        return item('ap_tv_55_wall', 40, 'TV');
      if (cls === 'receiver' || /soundbar|receiver|avr/.test(name))
        return item('ap_soundbar', 41, 'soundbar');
      return item('ap_speaker_smart', 42, 'speaker');
    case 'lock':
      return item('sn_lock', 50, 'lock');
    case 'camera':
      return item(
        /doorbell|klingel/.test(name) ? 'sec_doorbell_cam' : 'sec_cam_indoor',
        55,
        'camera',
      );
    case 'alarm_control_panel':
      return item('sec_alarm_panel', 56, 'alarm panel');
    case 'siren':
      return item('sn_siren', 57, 'siren');
    case 'vacuum':
      return item('ap_robot_vacuum', 60, 'vacuum');
    case 'fan':
      return item(/ceiling|decke/.test(name) ? 'ap_ceiling_fan' : 'ap_fan_floor', 70, 'fan');
    case 'humidifier':
      return item(cls === 'dehumidifier' ? 'ap_dehumidifier' : 'ap_humidifier', 72, 'humidifier');
    case 'water_heater':
      return item('ap_boiler_tank', 74, 'water heater');
    case 'valve':
      return item('ut_water_valve', 76, 'valve');
    case 'remote':
      return item('marker', 78, 'remote');
    case 'switch': {
      const c = classifyEntity({
        entity,
        name: state.attributes.friendly_name,
        deviceClass: cls,
        icon: state.attributes.icon,
      }).cls;
      // a switch that says fan is a fan (the "Fan" gang of a two gang wall switch), and one that says light is a light: not a plain marker
      if (c === 'fan') return item(fanKindOf(name), 70, 'fan');
      if (c === 'light') return item(lightKind(name), 11, 'light');
      if (c === 'outlet') return item('sn_power_plug', 80, 'smart plug');
      return item('marker', 81, 'switch');
    }
    case 'binary_sensor': {
      const b = BINARY[cls];
      if (!b) return null; // battery, connectivity, problem, update and the rest are health readings, not devices
      return {
        entity,
        kind: b.kind,
        role: b.contact ? 'contact' : 'item',
        ...(b.contact ? { contactOn: b.contact } : {}),
        priority: b.priority,
        label: b.label,
      };
    }
    case 'sensor': {
      const s = SENSOR[cls];
      return s
        ? { entity, kind: s.kind, role: s.role, priority: s.priority, label: s.label }
        : null;
    }
    default:
      return null;
  }
}

/** Where in a room a catalog kind goes: against a wall, hanging from the ceiling or standing on the floor. Read from the catalog, so a new kind needs no table. */
export type Spot = 'wall' | 'ceiling' | 'floor';
export function spotOf(kind: string): Spot {
  const def = CATALOG[kind];
  if (!def) return 'floor';
  if (def.wall) return 'wall';
  return def.h >= 2.3 ? 'ceiling' : 'floor';
}

/** Every kind this table can answer with, for the test that checks they exist. */
export const MAPPED_KINDS: readonly string[] = [
  ...new Set([
    ...NAME_LIGHTS.map(([, k]) => k),
    'ceiling_light',
    ...Object.values(BINARY).map((b) => b.kind),
    ...Object.values(SENSOR).map((s) => s.kind),
    'ap_thermostat_square',
    'curtain',
    'sn_garage_tilt',
    'ap_tv_55_wall',
    'ap_soundbar',
    'ap_speaker_smart',
    'sn_lock',
    'sec_doorbell_cam',
    'sec_cam_indoor',
    'sec_alarm_panel',
    'sn_siren',
    'ap_robot_vacuum',
    'ap_ceiling_fan',
    'ap_extractor_fan',
    'ap_fan_floor',
    'ap_dehumidifier',
    'ap_humidifier',
    'ap_boiler_tank',
    'ut_water_valve',
    'marker',
    'sn_power_plug',
  ]),
];
