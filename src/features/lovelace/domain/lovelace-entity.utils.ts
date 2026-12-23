import { lightColor, type Rgb } from '@/features/lovelace/domain/look.adapter';
import { withUnit } from '@/features/lovelace/domain/lovelace-format.utils';
import type { Hass, HassEntity, HassStates } from '@/features/lovelace/domain/lovelace-hass.model';

// Reading Home Assistant entities the way every card does: names, numbers, units, on/off, an icon and a colour. Pure; a missing entity is `undefined` and never throws.

export const domainOf = (id: string): string => id.slice(0, Math.max(0, id.indexOf('.')));

export const GONE_STATES: readonly string[] = ['unavailable', 'unknown', 'none', ''];
/** No entity, or one that reports nothing usable. */
export const isGone = (st?: HassEntity): boolean => !st || GONE_STATES.includes(st.state);

const OFF_STATES = [
  'off',
  'closed',
  'locked',
  'idle',
  'standby',
  'paused',
  'not_home',
  'unavailable',
  'unknown',
  'docked',
  'disarmed',
  'false',
  'none',
  '',
];
/** On, open, playing, heating, home... anything that is not an idle or empty state. */
export const isOn = (st?: HassEntity): boolean => !!st && !OFF_STATES.includes(st.state);

/** A finite number from a state or one of its attributes; null for text and for unavailable. */
export function numberOf(st: HassEntity | undefined, attribute?: string): number | null {
  if (!st) return null;
  const raw = attribute ? st.attributes[attribute] : st.state;
  if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export const attrText = (st: HassEntity | undefined, key: string): string | undefined => {
  const v = st?.attributes[key];
  return typeof v === 'string' && v ? v : undefined;
};
export const unitOf = (st?: HassEntity): string => attrText(st, 'unit_of_measurement') ?? '';
export const nameOf = (st: HassEntity | undefined, id = ''): string =>
  attrText(st, 'friendly_name') ??
  (id || st?.entity_id || '').replace(/^[^.]*\./, '').replaceAll('_', ' ');

/** 0..100 from a light's `brightness` (0..255). */
export const brightnessPct = (st?: HassEntity): number => {
  const b = numberOf(st, 'brightness');
  return st?.state === 'on' ? Math.round(((b ?? 255) / 255) * 100) : 0;
};

export const supportsBrightness = (st?: HassEntity): boolean => {
  const modes = st?.attributes.supported_color_modes;
  return Array.isArray(modes)
    ? modes.some((m) => m !== 'onoff')
    : numberOf(st, 'brightness') !== null;
};

const DOMAIN_ICON: Record<string, string> = {
  light: 'mdi:lightbulb',
  switch: 'mdi:toggle-switch',
  climate: 'mdi:thermostat',
  cover: 'mdi:window-shutter',
  media_player: 'mdi:play-box',
  sensor: 'mdi:eye',
  binary_sensor: 'mdi:checkbox-blank-circle-outline',
  person: 'mdi:account',
  weather: 'mdi:weather-partly-cloudy',
  scene: 'mdi:palette',
  script: 'mdi:script-text',
  automation: 'mdi:robot',
  fan: 'mdi:fan',
  lock: 'mdi:lock',
  camera: 'mdi:video',
  vacuum: 'mdi:robot-vacuum',
  input_boolean: 'mdi:toggle-switch',
  input_number: 'mdi:ray-vertex',
  humidifier: 'mdi:air-humidifier',
  water_heater: 'mdi:water-boiler',
  alarm_control_panel: 'mdi:shield-home',
  device_tracker: 'mdi:crosshairs-gps',
  sun: 'mdi:white-balance-sunny',
  update: 'mdi:package-up',
};
const CLASS_ICON: Record<string, string> = {
  temperature: 'mdi:thermometer',
  humidity: 'mdi:water-percent',
  power: 'mdi:flash',
  energy: 'mdi:lightning-bolt',
  battery: 'mdi:battery',
  illuminance: 'mdi:brightness-5',
  pressure: 'mdi:gauge',
  voltage: 'mdi:sine-wave',
  current: 'mdi:current-ac',
  co2: 'mdi:molecule-co2',
  motion: 'mdi:motion-sensor',
  occupancy: 'mdi:home-account',
  door: 'mdi:door',
  window: 'mdi:window-closed',
  smoke: 'mdi:smoke-detector',
  moisture: 'mdi:water-alert',
  gas: 'mdi:gas-cylinder',
  garage: 'mdi:garage',
  shutter: 'mdi:window-shutter',
  blind: 'mdi:blinds',
  curtain: 'mdi:curtains',
};

const LAMP_WORD =
  /(?:^|[\s_.-])(lights?|lamps?|lampe|bulbs?|spots?|sconces?|chandeliers?)(?=$|[\s_.-])/i;

/**
 * A plain switch (or input boolean) that drives a light is common (a smart plug, a relay) and Home Assistant draws it with the generic switch glyph. When it has no icon of its own
 * and its name says light or lamp, it gets a lamp: `mdi:lamp` for "lamp", `mdi:ceiling-light` for the rest. A switch with an icon set in Home Assistant, or a real device class
 * other than `outlet` and `switch`, is never touched. Undefined for everything else.
 */
export function lampIconOf(st: HassEntity | undefined, id = ''): string | undefined {
  const eid = id || st?.entity_id || '';
  const domain = domainOf(eid);
  if (domain !== 'switch' && domain !== 'input_boolean') return undefined;
  if (attrText(st, 'icon')) return undefined;
  const cls = attrText(st, 'device_class');
  if (cls && cls !== 'outlet' && cls !== 'switch') return undefined;
  const word = LAMP_WORD.exec(
    `${attrText(st, 'friendly_name') ?? ''} ${eid.slice(eid.indexOf('.') + 1)}`,
  )?.[1];
  if (!word) return undefined;
  return /^lamp/i.test(word) ? 'mdi:lamp' : 'mdi:ceiling-light';
}

/** The `mdi:` icon of an entity: its own `icon` attribute, then a lamp for a light-like switch, then its device class, then its domain. */
export function iconOf(st: HassEntity | undefined, id = ''): string {
  const own = attrText(st, 'icon');
  if (own) return own;
  const lamp = lampIconOf(st, id);
  if (lamp) return lamp;
  const cls = attrText(st, 'device_class');
  if (cls && CLASS_ICON[cls]) return CLASS_ICON[cls];
  return DOMAIN_ICON[domainOf(id || st?.entity_id || '')] ?? 'mdi:shape';
}

const rgbCss = (c: Rgb): string => `rgb(${c[0]} ${c[1]} ${c[2]})`;
const HVAC_COLOR: Record<string, string> = {
  heating: '#ff8a3d',
  cooling: '#4aa8ff',
  drying: '#6fd6c4',
  fan: '#9bb0c8',
};

/** The colour an entity shines in: a light its real colour, a climate its heating or cooling hue, a drying dehumidifier teal, the rest null (the card's accent). */
export function stateColor(st?: HassEntity): string | null {
  if (!st) return null;
  const domain = domainOf(st.entity_id);
  if (domain === 'light') return st.state === 'on' ? rgbCss(lightColor(st)) : null;
  if (domain === 'climate') return HVAC_COLOR[attrText(st, 'hvac_action') ?? ''] ?? null;
  if (domain === 'humidifier')
    return attrText(st, 'action') === 'drying' ? HVAC_COLOR.drying : null;
  return null;
}

/** The entity of `id` in a states map, or undefined. */
export const stateOf = (
  states: HassStates | undefined,
  id: string | undefined,
): HassEntity | undefined => (id ? states?.[id] : undefined);

/** The ids of every entity in `hass` of these domains (sorted), for the card pickers' stub configs. */
export function entitiesOf(hass: Pick<Hass, 'states'>, domains: readonly string[]): string[] {
  return Object.keys(hass.states)
    .filter((id) => domains.includes(domainOf(id)))
    .sort();
}

/** The entities of the domains that are currently usable first (so a stub card shows something alive). */
export function pickEntities(
  hass: Pick<Hass, 'states'>,
  domains: readonly string[],
  count: number,
  deviceClass?: string,
): string[] {
  const all = entitiesOf(hass, domains).filter(
    (id) => !deviceClass || attrText(hass.states[id], 'device_class') === deviceClass,
  );
  const alive = all.filter((id) => !isGone(hass.states[id]));
  return [...alive, ...all.filter((id) => !alive.includes(id))].slice(0, count);
}

/** Entity ids named by a config list whose rows are ids or `{ entity: id }` objects (what `entities:` and `series:` hold). Anything else is skipped. */
export function entityRefs(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((row: unknown) => {
    if (typeof row === 'string') return [row];
    if (row && typeof row === 'object' && 'entity' in row && typeof row.entity === 'string')
      return [row.entity];
    return [];
  });
}

const titleCase = (t: string): string =>
  t.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

/** The state in words when Home Assistant's own formatter is not available: a number with its unit, else the state with underscores removed. */
export function stateLabel(st: HassEntity | undefined, locale?: string): string {
  if (!st) return '';
  if (['unavailable', 'unknown'].includes(st.state)) return titleCase(st.state);
  const n = numberOf(st);
  if (n !== null && st.state.trim() !== '' && !Number.isNaN(Number(st.state)))
    return withUnit(n, unitOf(st), undefined, locale);
  return titleCase(st.state);
}

/** The rows of an `entities:` or `series:` list as objects: a plain id becomes `{ entity: id }`, objects without an entity id are dropped. */
export function entityRows<T extends Record<string, unknown> = Record<string, unknown>>(
  list: unknown,
): (T & { entity: string })[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((row: unknown) => {
    if (typeof row === 'string') return [{ entity: row } as T & { entity: string }];
    if (row && typeof row === 'object' && 'entity' in row && typeof row.entity === 'string')
      return [row as T & { entity: string }];
    return [];
  });
}
