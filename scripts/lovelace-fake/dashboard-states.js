// SYNTHETIC states for the dashboard preview page: every entity id mentioned in a dashboard gets a plausible, invented state built from what its id says (infer.mjs). No real
// values, ever: a number comes from a hash of the id, so the page looks the same on every load.
import { inferEntity } from '/dashboard/infer.mjs';
import { homelabState } from './dashboard-homelab-states.js';
import { healthPhonesFor } from './health-family.js';

const DOMAINS = new Set([
  'light',
  'switch',
  'fan',
  'climate',
  'humidifier',
  'sensor',
  'binary_sensor',
  'person',
  'media_player',
  'weather',
  'camera',
  'scene',
  'script',
  'automation',
  'update',
  'alarm_control_panel',
  'todo',
  'calendar',
  'lock',
  'cover',
  'device_tracker',
  'sun',
  'input_boolean',
  'input_number',
  'input_select',
  'input_text',
  'input_datetime',
  'button',
  'number',
  'select',
  'vacuum',
  'remote',
  'event',
  'image',
  'zone',
  'water_heater',
  'siren',
  'valve',
  'lawn_mower',
  'group',
  'timer',
  'counter',
]);
const ID = /^([a-z_]+)\.[a-z0-9_]+$/;
const SKIP_KEYS = new Set(['service', 'action', 'perform_action', 'icon', 'tap_action_service']);

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const pick = (id, list, salt = 0) => list[(hash(id) + salt) % list.length];
const between = (id, lo, hi, salt = 0) =>
  lo + ((((hash(id) >>> 3) + salt * 977) % 1000) / 1000) * (hi - lo);

/** Every entity id (a string like `light.kitchen` of a known domain) anywhere in a dashboard, in first-seen order. */
export function collectIds(node, out = new Set(), key = '') {
  if (typeof node === 'string') {
    const m = ID.exec(node);
    if (m && DOMAINS.has(m[1]) && !SKIP_KEYS.has(key)) out.add(node);
  } else if (Array.isArray(node)) for (const v of node) collectIds(v, out, key);
  else if (node && typeof node === 'object')
    for (const [k, v] of Object.entries(node)) collectIds(v, out, k);
  return out;
}

const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();

const LIGHT_MODES = [['color_temp'], ['rgb', 'color_temp'], ['brightness'], ['hs']];
function lightState(id, name, on) {
  const modes = pick(id, LIGHT_MODES);
  const attrs = { friendly_name: name, supported_color_modes: modes };
  if (!on) return ['off', attrs];
  attrs.brightness = Math.round(between(id, 90, 255));
  if (modes[0] === 'rgb')
    attrs.rgb_color = pick(id, [
      [255, 170, 90],
      [200, 160, 255],
      [120, 200, 255],
    ]);
  else if (modes[0] === 'hs') attrs.hs_color = [Math.round(between(id, 20, 60)), 60];
  else if (modes[0] === 'color_temp') attrs.color_temp_kelvin = Math.round(between(id, 2400, 4200));
  return ['on', attrs];
}

function sensor(id, e) {
  const o = e.object;
  const attrs = { friendly_name: e.name };
  if (e.device_class) attrs.device_class = e.device_class;
  if (e.unit) attrs.unit_of_measurement = e.unit;
  if (/program/.test(o) && !e.unit) return ['Cotton 40', attrs];
  if (/(remaining|elapsed)/.test(o))
    return [
      String(Math.round(between(id, 8, 90))),
      { ...attrs, device_class: 'duration', unit_of_measurement: 'min' },
    ];
  if (/progress/.test(o))
    return [String(Math.round(between(id, 20, 80))), { ...attrs, unit_of_measurement: '%' }];
  const range = {
    temperature: [18, 24],
    humidity: [40, 60],
    pressure: [1005, 1022],
    power: [20, 900],
    energy: [120, 4200],
    battery: [10, 95],
    carbon_dioxide: [450, 900],
    illuminance: [20, 400],
    monetary: [1, 40],
  }[e.device_class];
  if (range) {
    const v = between(id, range[0], range[1]);
    const out =
      e.device_class === 'battery' ||
      e.device_class === 'carbon_dioxide' ||
      e.device_class === 'illuminance'
        ? Math.round(v)
        : v.toFixed(1);
    return [
      String(out),
      {
        ...attrs,
        ...(e.device_class === 'energy' || e.device_class === 'power'
          ? { state_class: e.device_class === 'energy' ? 'total_increasing' : 'measurement' }
          : {}),
      },
    ];
  }
  return [String(Math.round(between(id, 2, 60))), attrs];
}

function binary(id, e) {
  const attrs = {
    friendly_name: e.name,
    ...(e.device_class ? { device_class: e.device_class } : {}),
  };
  const on =
    e.device_class !== 'moisture' &&
    hash(id) % (e.device_class === 'motion' || e.device_class === 'occupancy' ? 3 : 7) === 0;
  return [on ? 'on' : 'off', attrs];
}

function media(id, e) {
  const attrs = { friendly_name: e.name, supported_features: 152461, volume_level: 0.35 };
  if (hash(id) % 2 === 0) return ['idle', attrs];
  return [
    'playing',
    {
      ...attrs,
      media_title: 'Midnight City',
      media_artist: 'M83',
      media_album_name: 'Hurry Up, We Are Dreaming',
      media_duration: 243,
      media_position: 96,
      media_position_updated_at: iso(0),
      source: 'Spotify',
    },
  ];
}

const days = (n, unit) =>
  Array.from({ length: n }, (_, i) => ({
    datetime: new Date(Date.now() + i * unit).toISOString(),
    temperature: 18 + (i % 4),
    templow: 9 + (i % 3),
    condition: ['sunny', 'partlycloudy', 'rainy', 'cloudy'][i % 4],
    precipitation: i % 3 ? 1.2 : 0,
  }));

/** [state, attributes] for one id. */
function make(id) {
  const e = inferEntity(id);
  const a = { friendly_name: e.name };
  const lab = homelabState(id, e, { hash, between, iso });
  if (lab)
    return [
      lab[0],
      { ...a, ...(e.device_class ? { device_class: e.device_class } : {}), ...lab[1] },
    ];
  switch (e.domain) {
    case 'light':
      return lightState(id, e.name, hash(id) % 3 !== 0);
    case 'switch':
      return /(light|lamp)/.test(e.object)
        ? lightState(id, e.name, hash(id) % 2 === 0)
            .slice(0, 1)
            .concat([a])
        : [hash(id) % 3 === 0 ? 'on' : 'off', a];
    case 'fan':
      return ['off', { ...a, percentage: 0 }];
    case 'climate':
      return [
        'heat',
        {
          ...a,
          current_temperature: 20.8,
          temperature: 22,
          min_temp: 7,
          max_temp: 30,
          target_temp_step: 0.5,
          hvac_action: 'heating',
          hvac_modes: ['off', 'heat', 'auto'],
          preset_modes: ['home', 'away', 'sleep'],
          preset_mode: 'home',
          current_humidity: 48,
        },
      ];
    case 'humidifier':
      return [
        'on',
        {
          ...a,
          device_class: 'dehumidifier',
          humidity: 50,
          current_humidity: 56,
          min_humidity: 30,
          max_humidity: 80,
          mode: 'auto',
          available_modes: ['auto', 'boost'],
        },
      ];
    case 'sensor':
      return sensor(id, e);
    case 'binary_sensor':
      return binary(id, e);
    case 'person':
      return [
        hash(id) % 3 === 2 ? 'not_home' : 'home',
        { ...a, entity_picture: undefined, source: 'device_tracker.synthetic' },
      ];
    case 'media_player':
      return media(id, e);
    case 'weather':
      return [
        'partlycloudy',
        {
          ...a,
          temperature: 17,
          humidity: 64,
          wind_speed: 14,
          wind_bearing: 240,
          pressure: 1014,
          temperature_unit: '°C',
          forecast: days(5, 86400e3),
        },
      ];
    case 'camera':
      return ['idle', { ...a, supported_features: 2 }];
    case 'scene':
      return [iso((hash(id) % 5) * 3600e3), a];
    case 'script':
      return ['off', { ...a, last_triggered: iso(7200e3) }];
    case 'automation':
      return ['on', { ...a, last_triggered: iso(3600e3 * (1 + (hash(id) % 20))), mode: 'single' }];
    case 'update':
      return hash(id) % 6 === 0
        ? [
            'on',
            {
              ...a,
              title: e.name,
              installed_version: '1.2.0',
              latest_version: '1.3.0',
              in_progress: false,
              skipped_version: null,
              release_url: null,
              supported_features: 17,
            },
          ]
        : [
            'off',
            {
              ...a,
              title: e.name,
              installed_version: '1.3.0',
              latest_version: '1.3.0',
              in_progress: false,
              supported_features: 17,
            },
          ];
    case 'alarm_control_panel':
      return [
        'armed_home',
        { ...a, code_arm_required: false, code_format: null, supported_features: 63 },
      ];
    case 'todo':
      return [String(1 + (hash(id) % 5)), { ...a, supported_features: 15 }];
    case 'calendar':
      return ['off', a];
    case 'lock':
      return ['locked', a];
    case 'cover':
      return ['open', { ...a, current_position: 70, supported_features: 15 }];
    case 'device_tracker':
      return ['home', a];
    case 'sun':
      return [
        'above_horizon',
        {
          ...a,
          elevation: 32,
          azimuth: 190,
          next_rising: iso(-14 * 3600e3),
          next_setting: iso(-3 * 3600e3),
        },
      ];
    case 'input_boolean':
      return ['off', a];
    case 'input_number':
      return ['35', { ...a, min: 0, max: 100, step: 1, mode: 'slider' }];
    case 'vacuum':
      return ['docked', { ...a, battery_level: 92 }];
    case 'button':
      return ['unknown', a];
    case 'zone':
      return ['1', a];
    default:
      return ['unknown', a];
  }
}

const stamp = (id, state, attributes) => ({
  entity_id: id,
  state,
  attributes: Object.fromEntries(Object.entries(attributes).filter(([, v]) => v !== undefined)),
  last_changed: iso(3600e3 * (1 + (hash(id) % 30))),
  last_updated: iso(60e3 * (1 + (hash(id) % 50))),
  context: { id: 'synthetic', parent_id: null, user_id: null },
});

/** The synthetic world of a dashboard: `{ states, registry }` for every id, plus a phone with the full Apple Health sensors for each person (the weather forecast is left to the subscription). */
export function syntheticWorld(ids) {
  const states = Object.fromEntries([...ids].map((id) => [id, stamp(id, ...make(id))]));
  const people = [...ids].filter((id) => id.startsWith('person.')).map((id) => id.slice(7));
  const phones = healthPhonesFor(people, (id, state, attributes) => stamp(id, state, attributes));
  for (const s of phones.states) states[s.entity_id] = s;
  for (const slug of people)
    states[`person.${slug}`].attributes.source = `device_tracker.${slug}_iphone`;
  const entities = Object.fromEntries(
    [...ids].map((id) => [
      id,
      {
        entity_id: id,
        platform: 'synthetic',
        entity_category: /battery|update\./.test(id) ? 'diagnostic' : null,
      },
    ]),
  );
  return {
    states,
    registry: {
      areas: {},
      devices: phones.registry.devices,
      entities: { ...entities, ...phones.registry.entities },
    },
  };
}
