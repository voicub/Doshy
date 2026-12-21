// Deterministic data for scripts/perf/fake-ha.mjs: a home (entities, areas, devices, registries) and time series (history, statistics, logbook).
// Pure: the same seed gives the same ids and values. No Math.random, no clock except the arguments.

const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const BASE_T = Date.UTC(2026, 0, 1);
const iso = (t) => new Date(t).toISOString();

/** FNV-1a of a string as a unit float in [0, 1). */
export function u01(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** mulberry32: a small seeded PRNG returning floats in [0, 1). */
export function createPrng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROOMS = [
  ['living_room', 'Living Room', 'ground_floor'],
  ['kitchen', 'Kitchen', 'ground_floor'],
  ['dining_room', 'Dining Room', 'ground_floor'],
  ['hallway', 'Hallway', 'ground_floor'],
  ['garage', 'Garage', 'basement'],
  ['laundry', 'Laundry', 'basement'],
  ['bedroom', 'Bedroom', 'first_floor'],
  ['master_bedroom', 'Master Bedroom', 'first_floor'],
  ['kids_room', 'Kids Room', 'first_floor'],
  ['bathroom', 'Bathroom', 'first_floor'],
  ['office', 'Office', 'first_floor'],
  ['garden', 'Garden', 'ground_floor'],
];
const FLOORS = [
  { floor_id: 'basement', name: 'Basement', level: -1 },
  { floor_id: 'ground_floor', name: 'Ground floor', level: 0 },
  { floor_id: 'first_floor', name: 'First floor', level: 1 },
];
const SENSOR_KINDS = {
  temperature: { unit: '°C', lo: 15, hi: 28, icon: 'mdi:thermometer' },
  humidity: { unit: '%', lo: 30, hi: 70, icon: 'mdi:water-percent' },
  power: { unit: 'W', lo: 0, hi: 2000, icon: 'mdi:flash' },
  energy: { unit: 'kWh', lo: 0, hi: 0, icon: 'mdi:lightning-bolt', total: true },
  battery: { unit: '%', lo: 5, hi: 100, icon: 'mdi:battery' },
  carbon_dioxide: { unit: 'ppm', lo: 400, hi: 1400, icon: 'mdi:molecule-co2', slug: 'co2' },
  illuminance: { unit: 'lx', lo: 0, hi: 800, icon: 'mdi:brightness-5' },
  voltage: { unit: 'V', lo: 225, hi: 240, icon: 'mdi:sine-wave' },
};
const SENSOR_NAMES = Object.keys(SENSOR_KINDS);
const BINARY = ['motion', 'door', 'window', 'presence'];
const ONOFF = ['on', 'off'];
const OPTIONS = {
  light: ONOFF,
  switch: ONOFF,
  fan: ONOFF,
  binary_sensor: ONOFF,
  update: ONOFF,
  automation: ONOFF,
  cover: ['open', 'closed'],
  lock: ['locked', 'unlocked'],
  climate: ['heat', 'cool', 'off'],
  media_player: ['idle', 'playing', 'paused', 'off'],
  vacuum: ['docked', 'cleaning'],
  person: ['home', 'not_home'],
  device_tracker: ['home', 'not_home'],
};
// [domain, share of the entities]; sensor takes the remainder
const MIX = [
  ['light', 0.08],
  ['switch', 0.1],
  ['binary_sensor', 0.12],
  ['climate', 0.02],
  ['cover', 0.03],
  ['media_player', 0.02],
  ['device_tracker', 0.015],
  ['update', 0.03],
  ['automation', 0.04],
  ['scene', 0.03],
  ['script', 0.02],
  ['camera', 0.01],
  ['vacuum', 0.005],
  ['lock', 0.01],
  ['fan', 0.01],
  ['number', 0.03],
  ['select', 0.02],
];

const title = (s) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** The value of a numeric sensor at a moment: a daily curve plus bucketed noise; energy counters only grow. */
export function valueAt(spec, t) {
  if (spec.fn) return spec.fn(t); // a fixture that brings its own curve (fake-ha-health.mjs)
  const k = SENSOR_KINDS[spec.kind];
  const h = u01(spec.id);
  if (k.total)
    return Math.round((20000 + h * 1000 + ((t - BASE_T) / HOUR) * (0.05 + h * 0.25)) * 100) / 100;
  const wave =
    0.5 +
    0.3 * Math.sin((2 * Math.PI * t) / DAY + h * 6.28) +
    0.3 * (u01(spec.id + Math.floor(t / (5 * MIN))) - 0.5);
  return Math.round((k.lo + (k.hi - k.lo) * Math.min(1, Math.max(0, wave))) * 10) / 10;
}

/** The discrete state of an entity at a moment: one random pick per 30 minute slot, the change landing at a hashed offset inside it. */
function discreteAt(spec, t) {
  const slot = Math.floor(t / (30 * MIN));
  const pick = (s) => spec.options[Math.floor(u01(`${spec.id}:${s}`) * spec.options.length)];
  const changeAt = slot * 30 * MIN + Math.floor(u01(`${spec.id}:o${slot}`) * 30 * MIN);
  return t >= changeAt ? pick(slot) : pick(slot - 1);
}

function attributesOf(spec, rnd, state) {
  const a = { friendly_name: spec.name };
  if (spec.deviceClass) a.device_class = spec.deviceClass;
  const pct = (lo, hi) => Math.round(lo + rnd() * (hi - lo));
  switch (spec.domain) {
    case 'sensor': {
      const k = SENSOR_KINDS[spec.kind];
      Object.assign(a, {
        unit_of_measurement: k.unit,
        state_class: k.total ? 'total_increasing' : 'measurement',
      });
      break;
    }
    case 'binary_sensor':
      Object.assign(a, { battery_level: pct(10, 100) });
      break;
    case 'light':
      Object.assign(a, {
        supported_color_modes: ['color_temp', 'xy'],
        color_mode: 'color_temp',
        effect: null,
        supported_features: 44,
        brightness: state === 'on' ? pct(10, 255) : null,
        color_temp: pct(153, 500),
        color_temp_kelvin: pct(2000, 6500),
        hs_color: [pct(0, 360), pct(0, 100)],
        rgb_color: [pct(0, 255), pct(0, 255), pct(0, 255)],
      });
      break;
    case 'switch':
      Object.assign(a, {
        current_power_w: pct(0, 300),
      });
      break;
    case 'climate':
      Object.assign(a, {
        hvac_modes: ['off', 'heat', 'cool', 'auto'],
        min_temp: 7,
        max_temp: 35,
        target_temp_step: 0.5,
        current_temperature: pct(18, 24),
        temperature: pct(19, 23),
        hvac_action: 'heating',
        preset_modes: ['eco', 'comfort'],
        preset_mode: 'comfort',
        supported_features: 401,
      });
      break;
    case 'cover':
      Object.assign(a, {
        current_position: pct(0, 100),
        supported_features: 15,
        icon: 'mdi:blinds',
      });
      break;
    case 'media_player':
      Object.assign(a, {
        volume_level: +rnd().toFixed(2),
        is_volume_muted: false,
        media_title: 'Track ' + pct(1, 99),
        media_artist: 'Artist ' + pct(1, 20),
        media_duration: 240,
        media_position: pct(0, 240),
        media_position_updated_at: iso(BASE_T),
        source_list: ['TV', 'Spotify', 'HDMI 1'],
        source: 'Spotify',
        supported_features: 152461,
        entity_picture: `/api/media_player_proxy/${spec.id}?token=${spec.id.length}abc`,
      });
      break;
    case 'person':
      Object.assign(a, {
        id: spec.id.slice(7),
        latitude: +(44.43 + rnd() * 0.02).toFixed(6),
        longitude: +(26.1 + rnd() * 0.02).toFixed(6),
        gps_accuracy: pct(5, 50),
        source: 'device_tracker.' + spec.id.slice(7) + '_phone',
        user_id: 'u' + Math.floor(rnd() * 1e9).toString(16),
        device_trackers: ['device_tracker.' + spec.id.slice(7) + '_phone'],
        editable: true,
      });
      break;
    case 'device_tracker':
      Object.assign(a, {
        source_type: 'gps',
        latitude: +(44.43 + rnd() * 0.02).toFixed(6),
        longitude: +(26.1 + rnd() * 0.02).toFixed(6),
        gps_accuracy: pct(5, 50),
        battery_level: pct(5, 100),
      });
      break;
    case 'weather':
      Object.assign(a, {
        temperature: 21.4,
        apparent_temperature: 20.7,
        pressure: 1014,
        humidity: 58,
        wind_speed: 11.2,
        wind_bearing: 240,
        visibility: 10,
        temperature_unit: '°C',
        pressure_unit: 'hPa',
        wind_speed_unit: 'km/h',
        visibility_unit: 'km',
        precipitation_unit: 'mm',
        attribution: 'Weather forecast from met.no',
        supported_features: 7,
      });
      break;
    case 'sun':
      Object.assign(a, {
        next_dawn: iso(BASE_T + 5 * HOUR),
        next_dusk: iso(BASE_T + 17 * HOUR),
        next_midnight: iso(BASE_T + 22 * HOUR),
        next_noon: iso(BASE_T + 10 * HOUR),
        next_rising: iso(BASE_T + 6 * HOUR),
        next_setting: iso(BASE_T + 16 * HOUR),
        elevation: 12.5,
        azimuth: 188.2,
        rising: false,
      });
      break;
    case 'update':
      Object.assign(a, {
        installed_version: '1.2.3',
        latest_version: '1.2.4',
        release_url: 'https://example.invalid/release',
        title: spec.name,
        auto_update: false,
        in_progress: false,
        skipped_version: null,
        entity_picture: '/api/brands/integration/x/icon.png',
        supported_features: 23,
      });
      break;
    case 'automation':
      Object.assign(a, {
        id: String(1700000000000 + spec.n),
        last_triggered: iso(BASE_T - pct(1, 500) * HOUR),
        mode: 'single',
        current: 0,
        max: 10,
      });
      break;
    case 'camera':
      Object.assign(a, {
        access_token: 'tok' + spec.n,
        entity_picture: `/api/camera_proxy/${spec.id}?token=tok${spec.n}`,
        frontend_stream_type: 'hls',
        supported_features: 2,
      });
      break;
    case 'number':
      Object.assign(a, { min: 0, max: 100, step: 1, mode: 'slider', unit_of_measurement: '%' });
      break;
    case 'select':
      Object.assign(a, { options: ['Eco', 'Comfort', 'Boost'] });
      break;
    default:
      a.icon = 'mdi:play';
  }
  return a;
}

function stateOf(spec, rnd) {
  if (spec.kind) return String(valueAt(spec, BASE_T));
  if (spec.options) return spec.options[Math.floor(rnd() * spec.options.length)];
  if (spec.domain === 'weather') return 'sunny';
  if (spec.domain === 'sun') return 'below_horizon';
  if (spec.domain === 'number') return String(Math.floor(rnd() * 100));
  if (spec.domain === 'select') return 'Comfort';
  if (spec.domain === 'camera') return 'idle';
  return new Date(BASE_T - Math.floor(rnd() * 1e9)).toISOString(); // scene, script, update-less: a timestamp, like scene states
}

const specOf = (id, domain, name, n, extra) => ({
  id,
  domain,
  name,
  n,
  options: OPTIONS[domain] ?? null,
  ...extra,
});

/** Builds the home: entity specs and states, areas, floors, devices and the three registries. */
export function buildHome({ entities, seed }) {
  const rnd = createPrng(seed);
  const devices = Array.from(
    { length: Math.min(100, Math.max(4, Math.floor(entities / 12))) },
    (_, i) => {
      const room = ROOMS[i % ROOMS.length];
      return {
        id: `dev${((i * 2654435761) >>> 0).toString(16).padStart(8, '0')}`,
        name: `${title(room[0])} Device ${i + 1}`,
        area_id: room[0],
        manufacturer: ['IKEA', 'Philips', 'Aqara', 'Shelly'][i % 4],
        model: `M-${100 + (i % 17)}`,
        disabled_by: null,
      };
    },
  );
  const specs = [];
  const used = new Set();
  const add = (domain, name, extra = {}) => {
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    let id = `${domain}.${base}`;
    for (let k = 2; used.has(id); k++) id = `${domain}.${base}_${k}`;
    used.add(id);
    const device = extra.global || rnd() < 0.1 ? null : devices[Math.floor(rnd() * devices.length)];
    const area = extra.global
      ? null
      : (device?.area_id ?? ROOMS[Math.floor(rnd() * ROOMS.length)][0]);
    specs.push(
      specOf(id, domain, name, specs.length, {
        device: device?.id ?? null,
        area,
        deviceClass: extra.deviceClass,
        kind: extra.kind ?? null,
      }),
    );
  };
  add('sun', 'Sun', { global: true });
  add('weather', 'Home', { global: true });
  for (const p of ['Alex', 'Sam', 'Robin', 'Kim']) add('person', p, { global: true });
  const target = Math.max(entities, specs.length);
  for (const [domain, share] of MIX) {
    const count = Math.max(1, Math.round(target * share));
    for (let i = 0; i < count && specs.length < target; i++) {
      const room = title(ROOMS[Math.floor(rnd() * ROOMS.length)][0]);
      add(
        domain,
        `${room} ${title(domain === 'binary_sensor' ? BINARY[i % 4] : domain)} ${i + 1}`,
        { deviceClass: domain === 'binary_sensor' ? BINARY[i % 4] : undefined },
      );
    }
  }
  for (let i = 0; specs.length < target; i++) {
    const kind = SENSOR_NAMES[i % SENSOR_NAMES.length];
    const room = title(ROOMS[Math.floor(rnd() * ROOMS.length)][0]);
    add('sensor', `${room} ${title(SENSOR_KINDS[kind].slug ?? kind)} ${i + 1}`, {
      kind,
      deviceClass: kind,
    });
  }
  const states = new Map();
  for (const s of specs) {
    const at = BASE_T - Math.floor(rnd() * 5 * DAY);
    const st = stateOf(s, rnd);
    states.set(s.id, {
      entity_id: s.id,
      state: st,
      attributes: attributesOf(s, rnd, st),
      last_changed: iso(at),
      last_updated: iso(at),
      context: {
        id: `01FAKE${s.n.toString(36).padStart(20, '0').toUpperCase()}`,
      },
    });
  }
  const regOf = (s, extra = {}) => ({
    entity_id: s.id,
    id: u01(s.id).toString(16).slice(2, 34),
    device_id: s.device,
    area_id: s.device ? null : s.area,
    platform: ['zha', 'hue', 'mqtt', 'shelly'][s.n % 4],
    name: null,
    original_name: s.name,
    device_class: null,
    original_device_class: s.deviceClass ?? null,
    disabled_by: null,
    hidden_by: null,
    entity_category: s.n % 20 === 0 ? 'diagnostic' : null,
    unique_id: `u-${s.n}`,
    labels: [],
    options: {},
    ...extra,
  });
  const registry = specs.map((s) => regOf(s));
  for (let i = 0; i < Math.floor(specs.length * 0.15); i++) {
    const s = specs[(i * 7) % specs.length];
    registry.push(
      regOf(
        { ...s, id: `${s.id}_old${i}`, n: s.n + 100000 },
        { disabled_by: 'user', hidden_by: i % 3 === 0 ? 'user' : null },
      ),
    );
  }
  const areaEntities = new Map(ROOMS.map((r) => [r[0], []]));
  for (const s of specs) {
    const area = s.device ? devices.find((d) => d.id === s.device).area_id : s.area;
    if (area) areaEntities.get(area).push(s.id);
  }
  return {
    specs,
    states,
    devices,
    registry,
    areaEntities,
    floors: FLOORS,
    areas: ROOMS.map(([area_id, name, floor_id]) => ({
      area_id,
      name,
      floor_id,
      picture: null,
      aliases: [],
      icon: null,
      labels: [],
    })),
    statIds: specs
      .filter((s) => s.kind)
      .slice(0, 40)
      .map((s) => s.id),
    config: {
      latitude: 44.4268,
      longitude: 26.1025,
      elevation: 80,
      unit_system: {
        length: 'km',
        mass: 'g',
        temperature: '°C',
        volume: 'L',
        wind_speed: 'km/h',
        pressure: 'hPa',
        accumulated_precipitation: 'mm',
      },
      location_name: 'Fake Home',
      time_zone: 'Europe/Bucharest',
      language: 'en',
      country: 'RO',
      currency: 'EUR',
      radius: 100,
      version: '2025.1.0',
      state: 'RUNNING',
      components: ['api', 'light', 'sensor', 'recorder', 'history', 'logbook', 'calendar'],
      whitelist_external_dirs: [],
      allowlist_external_dirs: [],
      config_dir: '/config',
    },
  };
}

/** Numeric spec: the history walks a 5 minute grid; discrete spec: state changes; anything else: one row. */
export function historyRows(spec, current, startMs, endMs, { minimal, noAttributes }) {
  const first = {
    entity_id: spec.id,
    state: '',
    ...(noAttributes ? {} : { attributes: current.attributes }),
    last_changed: iso(startMs),
    last_updated: iso(startMs),
  };
  const rows = [];
  const emit = (t, state) => {
    if (rows.length && rows[rows.length - 1].state === state) return;
    const row =
      rows.length === 0
        ? first
        : minimal
          ? { state }
          : {
              entity_id: spec.id,
              state,
              ...(noAttributes ? {} : { attributes: current.attributes }),
            };
    row.state = state;
    row.last_changed = row.last_updated = iso(t);
    rows.push(row);
  };
  if (spec.kind) {
    const step = 5 * MIN;
    emit(startMs, String(valueAt(spec, startMs)));
    for (let t = Math.ceil((startMs + 1) / step) * step; t <= endMs; t += step)
      emit(t, String(valueAt(spec, t)));
  } else if (spec.options) {
    emit(startMs, discreteAt(spec, startMs));
    for (let t = Math.floor(startMs / (30 * MIN)) * 30 * MIN; t <= endMs; t += 30 * MIN) {
      const at = t + Math.floor(u01(`${spec.id}:o${t / (30 * MIN)}`) * 30 * MIN);
      if (at > startMs && at <= endMs) emit(at, discreteAt(spec, at));
    }
  } else emit(startMs, current.state);
  return rows;
}

/** `recorder/statistics_during_period` rows for the statistic sensors among `ids`, one per period bucket. */
export function statisticsRows(home, ids, startMs, endMs, periodMs) {
  const out = {};
  const bySpec = new Map(home.specs.map((s) => [s.id, s]));
  for (const id of ids) {
    const spec = bySpec.get(id);
    if (!home.statIds.includes(id) || !spec) continue;
    const rows = [];
    let sum = 0;
    for (
      let a = Math.ceil(startMs / periodMs) * periodMs;
      a + periodMs <= endMs && rows.length < 50000;
      a += periodMs
    ) {
      const [v0, v1] = [valueAt(spec, a), valueAt(spec, a + periodMs - 1)];
      const row = {
        start: a,
        end: a + periodMs,
        mean: spec.kind === 'energy' ? null : +((v0 + v1) / 2).toFixed(2),
        min: Math.min(v0, v1),
        max: Math.max(v0, v1),
        last_reset: null,
        state: v1,
      };
      if (spec.kind === 'energy')
        [row.sum, row.change] = [(sum += Math.max(0, v1 - v0)), Math.max(0, v1 - v0)];
      rows.push(row);
    }
    out[id] = rows;
  }
  return out;
}

export function statisticsMetadata(home, ids) {
  const bySpec = new Map(home.specs.map((s) => [s.id, s]));
  return ids
    .filter((id) => home.statIds.includes(id))
    .map((id) => {
      const s = bySpec.get(id);
      const unit = SENSOR_KINDS[s.kind].unit;
      return {
        statistic_id: id,
        name: null,
        source: 'recorder',
        unit_class: null,
        statistics_unit_of_measurement: unit,
        display_unit_of_measurement: unit,
        has_sum: s.kind === 'energy',
        has_mean: s.kind !== 'energy',
      };
    });
}

/** Logbook items for the discrete entities among `ids` (all of the first 60 when none), oldest first, 3000 at most. */
export function logbookItems(home, ids, startMs, endMs, whenOf) {
  const pool = home.specs.filter((s) => s.options && (ids.length ? ids.includes(s.id) : true));
  const out = [];
  for (const spec of ids.length ? pool : pool.slice(0, 60)) {
    for (const r of historyRows(spec, home.states.get(spec.id), startMs, endMs, {
      minimal: true,
      noAttributes: true,
    }).slice(1)) {
      out.push({
        when: whenOf(Date.parse(r.last_changed)),
        name: spec.name,
        state: r.state,
        entity_id: spec.id,
        context_user_id: null,
      });
      if (out.length >= 3000) return out;
    }
  }
  return out.sort((a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0));
}

export function forecastRows(type, nowMs) {
  const hourly = type === 'hourly';
  const n = hourly ? 48 : 7;
  const step = hourly ? HOUR : DAY;
  return Array.from({ length: n }, (_, i) => {
    const t = Math.floor(nowMs / step) * step + i * step;
    const h = u01(`fc${type}${i}`);
    return {
      datetime: iso(t),
      condition: ['sunny', 'cloudy', 'rainy', 'partlycloudy'][Math.floor(h * 4)],
      temperature: +(12 + h * 14).toFixed(1),
      ...(hourly ? {} : { templow: +(5 + h * 8).toFixed(1) }),
      precipitation: +(h * 3).toFixed(1),
      wind_speed: +(5 + h * 20).toFixed(1),
      humidity: Math.round(40 + h * 40),
    };
  });
}

/** A few calendar events around `startMs`: one timed, one all day, one recurring-looking. */
export function calendarEvents(entity, startMs) {
  const day = Math.floor(startMs / DAY) * DAY;
  return [0, 1, 2].map((i) => {
    const t = day + (i + 1) * DAY + 9 * HOUR;
    const allDay = i === 1;
    return {
      summary: `${entity.split('.')[1]} event ${i + 1}`,
      start: allDay ? { date: iso(t).slice(0, 10) } : { dateTime: iso(t) },
      end: allDay ? { date: iso(t + DAY).slice(0, 10) } : { dateTime: iso(t + HOUR) },
      description: 'Generated by fake-ha',
      location: 'Home',
      uid: `uid-${entity}-${i}`,
    };
  });
}
