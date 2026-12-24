// A fake Home Assistant `hass` object for the fake Lovelace page: a small household, history and statistics series made from a seeded generator, a service call spy and a fake
// render_template. Never talks to a real Home Assistant.

import { mediaFamilyStates } from './media-family.js';
import { shapeFamilyStates } from './shape-states.js';
import { estatsPrefs, estatsRows, estatsStates, isEstats } from './energy-stats-fake.js';
import { eflowPrefs, eflowStates } from './energy-flow-fake.js';
import { healthFamilyStates, healthRegistry, healthValue, isHealthId } from './health-family.js';
import { humidifierFamilyStates } from './humidifier-family.js';
import { servicesFamilyStates } from './services-family.js';

const now = () => Date.now();
const st = (entity_id, state, attributes = {}) => ({ entity_id, state: String(state), attributes, last_changed: new Date(now() - 3600e3).toISOString(), last_updated: new Date(now() - 60e3).toISOString() });

export function householdStates() {
  const s = [
    st('light.kitchen', 'on', { friendly_name: 'Kitchen', brightness: 178, supported_color_modes: ['color_temp'], color_temp_kelvin: 2700 }),
    st('light.living_room', 'on', { friendly_name: 'Living Room', brightness: 230, supported_color_modes: ['rgb'], rgb_color: [255, 90, 160] }),
    st('light.bedroom', 'off', { friendly_name: 'Bedroom', supported_color_modes: ['brightness'] }),
    st('light.hall', 'on', { friendly_name: 'Hall', brightness: 90, supported_color_modes: ['brightness'] }),
    st('light.desk', 'on', { friendly_name: 'Desk', brightness: 255, supported_color_modes: ['hs'], hs_color: [200, 80] }),
    st('switch.coffee', 'off', { friendly_name: 'Coffee machine' }),
    st('switch.garden_pump', 'on', { friendly_name: 'Garden pump' }),
    st('fan.bedroom', 'off', { friendly_name: 'Bedroom fan', percentage: 0 }),
    st('climate.living_room', 'heat', { friendly_name: 'Living room', current_temperature: 20.4, temperature: 21.5, min_temp: 7, max_temp: 30, target_temp_step: 0.5, hvac_action: 'heating', hvac_modes: ['off', 'heat', 'auto'], preset_modes: ['home', 'away', 'sleep'], preset_mode: 'home', current_humidity: 46 }),
    st('climate.bedroom', 'cool', { friendly_name: 'Bedroom', current_temperature: 24.1, temperature: 22, min_temp: 16, max_temp: 30, target_temp_step: 0.5, hvac_action: 'cooling', hvac_modes: ['off', 'cool', 'auto'] }),
    st('sensor.living_temperature', '20.4', { friendly_name: 'Living temperature', unit_of_measurement: '°C', device_class: 'temperature' }),
    st('sensor.living_humidity', '46', { friendly_name: 'Living humidity', unit_of_measurement: '%', device_class: 'humidity' }),
    st('sensor.outside_temperature', '8.2', { friendly_name: 'Outside', unit_of_measurement: '°C', device_class: 'temperature' }),
    st('sensor.power_now', '1480', { friendly_name: 'House power', unit_of_measurement: 'W', device_class: 'power' }),
    st('sensor.solar_power', '2650', { friendly_name: 'Solar', unit_of_measurement: 'W', device_class: 'power' }),
    st('sensor.grid_power', '-1170', { friendly_name: 'Grid', unit_of_measurement: 'W', device_class: 'power' }),
    st('sensor.battery_power', '620', { friendly_name: 'Battery power', unit_of_measurement: 'W', device_class: 'power' }),
    st('sensor.battery_level', '64', { friendly_name: 'Battery', unit_of_measurement: '%', device_class: 'battery' }),
    st('sensor.ev_power', '0', { friendly_name: 'EV charger', unit_of_measurement: 'W', device_class: 'power' }),
    st('sensor.heat_pump_power', '540', { friendly_name: 'Heat pump', unit_of_measurement: 'W', device_class: 'power' }),
    st('sensor.dryer_power', '310', { friendly_name: 'Dryer', unit_of_measurement: 'W', device_class: 'power' }),
    st('sensor.energy_total', '18432.6', { friendly_name: 'House energy', unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' }),
    st('sensor.solar_energy', '9120.4', { friendly_name: 'Solar energy', unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' }),
    st('sensor.grid_import', '9812.1', { friendly_name: 'Grid import', unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' }),
    st('sensor.grid_export', '4310.9', { friendly_name: 'Grid export', unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' }),
    st('sensor.electricity_price', '0.27', { friendly_name: 'Price', unit_of_measurement: 'EUR/kWh' }),
    st('sensor.co2', '612', { friendly_name: 'CO2', unit_of_measurement: 'ppm', device_class: 'co2' }),
    st('sensor.water_flow', '3.4', { friendly_name: 'Water flow', unit_of_measurement: 'L/min' }),
    st('person.anna', 'home', { friendly_name: 'Anna', entity_picture: '', battery_level: 78 }),
    st('person.mark', 'not_home', { friendly_name: 'Mark', battery_level: 31 }),
    st('device_tracker.anna_phone', 'home', { friendly_name: 'Anna phone', battery_level: 78 }),
    st('media_player.living_room', 'playing', { friendly_name: 'Living room speaker', media_title: 'Midnight City', media_artist: 'M83', media_album_name: "Hurry Up, We're Dreaming", volume_level: 0.42, media_duration: 243, media_position: 96, media_position_updated_at: new Date(now()).toISOString(), source: 'Spotify', source_list: ['Spotify', 'Radio', 'TV'], supported_features: 152461 }),
    st('weather.home', 'partlycloudy', { friendly_name: 'Home', temperature: 17, humidity: 64, wind_speed: 14, wind_bearing: 240, pressure: 1014, temperature_unit: '°C', forecast: [] }),
    st('cover.living_blinds', 'open', { friendly_name: 'Living blinds', current_position: 70, supported_features: 15, device_class: 'blind' }),
    st('cover.garage', 'closed', { friendly_name: 'Garage', current_position: 0, supported_features: 3, device_class: 'garage' }),
    st('scene.movie', 'scening', { friendly_name: 'Movie night' }),
    st('scene.morning', 'scening', { friendly_name: 'Good morning' }),
    st('scene.dinner', 'scening', { friendly_name: 'Dinner' }),
    st('scene.party', 'unknown', { friendly_name: 'Party' }),
    st('script.goodnight', 'off', { friendly_name: 'Goodnight' }),
    st('binary_sensor.front_door', 'off', { friendly_name: 'Front door', device_class: 'door' }),
    st('binary_sensor.hall_motion', 'on', { friendly_name: 'Hall motion', device_class: 'motion' }),
    st('binary_sensor.kitchen_window', 'on', { friendly_name: 'Kitchen window', device_class: 'window' }),
    st('lock.front', 'locked', { friendly_name: 'Front lock' }),
    st('sun.sun', 'above_horizon', { friendly_name: 'Sun', elevation: 32, azimuth: 190, next_rising: new Date(now() + 14 * 3600e3).toISOString(), next_setting: new Date(now() + 3 * 3600e3).toISOString() }),
    st('input_boolean.guest_mode', 'off', { friendly_name: 'Guest mode' }),
    st('input_number.target', '35', { friendly_name: 'Target', min: 0, max: 100 }),
    st('vacuum.robot', 'docked', { friendly_name: 'Robot', battery_level: 92 }),
    st('sensor.pattern_power', '640', { friendly_name: 'Pattern power', unit_of_measurement: 'W', device_class: 'power', state_class: 'measurement' }),
    st('sensor.pattern_energy', '1280.4', { friendly_name: 'Pattern energy', unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' }),
    st('binary_sensor.offline_demo', 'unavailable', { friendly_name: 'Offline sensor', device_class: 'door' }),
    st('binary_sensor.single_demo', 'on', { friendly_name: 'Always on', device_class: 'power' }),
    st('sensor.nodata_demo', '12', { friendly_name: 'No history sensor', unit_of_measurement: 'W' }),
    st('climate.office', 'heat_cool', { friendly_name: 'Office', current_temperature: 22.6, target_temp_low: 19, target_temp_high: 24, min_temp: 10, max_temp: 32, target_temp_step: 0.5, hvac_action: 'idle', hvac_modes: ['off', 'heat', 'cool', 'heat_cool', 'fan_only'], fan_modes: ['auto', 'low', 'medium', 'high'], fan_mode: 'auto', preset_modes: ['eco', 'comfort', 'boost'], preset_mode: 'comfort' }),
    st('climate.guest', 'off', { friendly_name: 'Guest room', current_temperature: 17.8, temperature: 20, min_temp: 7, max_temp: 30, target_temp_step: 1, hvac_modes: ['off', 'heat', 'auto'] }),
    st('climate.broken', 'unavailable', { friendly_name: 'Broken thermostat' }),
    st('humidifier.living', 'on', { friendly_name: 'Living humidifier', humidity: 55, current_humidity: 44, min_humidity: 30, max_humidity: 80 }),
    st('light.ghost', 'unavailable', { friendly_name: 'Ghost lamp' }),
    st('sensor.unavailable_demo', 'unavailable', { friendly_name: 'Broken sensor', unit_of_measurement: '°C' }),
    st('sensor.dense_power', '1210', { friendly_name: 'Dense power', unit_of_measurement: 'W', device_class: 'power', state_class: 'measurement' }),
    st('sensor.gappy_temperature', '19.8', { friendly_name: 'Gappy temperature', unit_of_measurement: '°C', device_class: 'temperature', state_class: 'measurement' }),
    st('sensor.drifting_temperature', '18.4', { friendly_name: 'Drifting temperature', unit_of_measurement: '°C', device_class: 'temperature', state_class: 'measurement' }),
    st('sensor.one_point', '21.5', { friendly_name: 'One reading', unit_of_measurement: '°C', device_class: 'temperature' }),
    st('sensor.door_sensor_battery', '9', { friendly_name: 'Door sensor battery', unit_of_measurement: '%', device_class: 'battery' }),
    st('sensor.garden_sensor_battery', '17', { friendly_name: 'Garden sensor battery', unit_of_measurement: '%', device_class: 'battery' }),
    st('binary_sensor.back_door', 'on', { friendly_name: 'Back door', device_class: 'door' }),
    st('alarm_control_panel.home', 'armed_home', { friendly_name: 'Home alarm' }),
    ...mediaFamilyStates(st),
    ...shapeFamilyStates(st),
    ...estatsStates(st),
    ...eflowStates(st),
    ...healthFamilyStates(st),
    ...humidifierFamilyStates(st),
    ...servicesFamilyStates(st),
  ];
  return Object.fromEntries(s.map((x) => [x.entity_id, x]));
}

// areas, the entity registry and devices the way the frontend hands them to cards (hass.areas, hass.entities, hass.devices); light.desk and the motion sensor are placed by their device
export function householdAreas() {
  const area = (area_id, name) => [area_id, { area_id, name }];
  const ent = (entity_id, area_id, device_id) => [entity_id, { entity_id, ...(area_id ? { area_id } : {}), ...(device_id ? { device_id } : {}) }];
  return {
    areas: Object.fromEntries([area('living_room', 'Living Room'), area('kitchen', 'Kitchen'), area('bedroom', 'Bedroom')]),
    devices: { dev_desk: { area_id: 'living_room' }, dev_motion: { area_id: 'living_room' } },
    entities: Object.fromEntries([
      ent('light.living_room', 'living_room'), ent('light.desk', null, 'dev_desk'), ent('sensor.living_temperature', 'living_room'), ent('sensor.living_humidity', 'living_room'),
      ent('binary_sensor.hall_motion', null, 'dev_motion'), ent('climate.living_room', 'living_room'), ent('scene.movie', 'living_room'), ent('scene.dinner', 'living_room'),
      ent('light.kitchen', 'kitchen'), ent('binary_sensor.kitchen_window', 'kitchen'), ent('scene.morning', 'kitchen'),
      ent('light.bedroom', 'bedroom'), ent('climate.bedroom', 'bedroom'),
    ]),
  };
}

// deterministic noise
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const SHAPES = {
  temperature: (t, r) => 18 + 4 * Math.sin(t / 86400e3 * 2 * Math.PI - 1.8) + r() * 0.6,
  humidity: (t, r) => 50 + 12 * Math.sin(t / 86400e3 * 2 * Math.PI + 1) + r() * 2,
  power: (t, r) => Math.max(0, 600 + 500 * Math.sin(t / 86400e3 * 2 * Math.PI * 3) + 700 * (r() > 0.93 ? 1 : 0) + r() * 120),
  solar: (t, r) => Math.max(0, 3200 * Math.sin(((t / 86400e3) % 1) * Math.PI * 2 - 1.9) * (0.7 + r() * 0.3)),
  battery: (t) => 50 + 40 * Math.sin(t / 86400e3 * 2 * Math.PI),
  energy: (t) => 18000 + (t - (Date.now() - 365 * 86400e3)) / 3600e3 * 0.9,
};
function value(id, t, r) {
  if (isHealthId(id)) return healthValue(id, t);
  if (id.includes('drifting')) {
    const day = t / 86400e3;
    return 17 + 3.5 * Math.sin(day * 1.7) + (3.2 + 1.4 * Math.cos(day * 2.3)) * Math.sin(day * 2 * Math.PI - 1.8) + r() * 0.5;
  }
  if (id.includes('pattern')) return patternAt(t) * (0.92 + r() * 0.16);
  if (id.includes('solar') && id.includes('power')) return SHAPES.solar(t, r);
  if (id.includes('battery_level')) return SHAPES.battery(t);
  if (id.includes('energy') || id.includes('import') || id.includes('export')) return SHAPES.energy(t) * (id.includes('solar') ? 0.5 : id.includes('export') ? 0.23 : 1);
  if (id.includes('power') || id.includes('flow')) return SHAPES.power(t, r);
  if (id.includes('humidity')) return SHAPES.humidity(t, r);
  return SHAPES.temperature(t, r);
}

// grid family (heatmap): a daily rhythm (morning and evening peaks, a later weekend), a slow season, a quiet week and a few spikes, so a heatmap has a shape to show
function patternAt(t) {
  const d = new Date(t);
  const h = d.getHours() + d.getMinutes() / 60;
  const weekend = d.getDay() === 0 || d.getDay() === 6;
  const peak = (c, w) => Math.exp(-((h - c) ** 2) / (2 * w * w));
  const daily = weekend ? 0.55 * peak(10.5, 2.2) + 0.9 * peak(19.5, 2) + 0.2 : 0.8 * peak(7.2, 1.3) + peak(19, 2.2) + 0.25;
  const doy = (t - new Date(d.getFullYear(), 0, 0).getTime()) / 86400e3;
  const season = 0.78 + 0.22 * Math.cos(((doy - 20) / 365) * 2 * Math.PI);
  const age = (Date.now() - t) / 86400e3;
  const away = age > 40 && age < 47 ? 0.18 : 1;
  const spike = Math.sin(Math.floor(t / 86400e3) * 12.9898) > 0.93 ? 1.7 : 1;
  return Math.max(0, 70 + 1700 * daily * season * away * spike);
}
const localMidnight = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };

export function fakeHistory(ids, from, to, states) {
  const out = {};
  for (const id of ids) {
    const s = states[id];
    const r = rng(hash(id));
    const rows = [];
    if (id.includes('nodata')) { out[id] = []; continue; }
    if (id.includes('offline') || id.includes('single')) { out[id] = [{ s: id.includes('offline') ? 'unavailable' : 'on', lu: from / 1000 }]; continue; }
    if (id.includes('door') || id.startsWith('person.')) {
      const opts = id.startsWith('person.') ? ['home', 'not_home'] : ['off', 'on'];
      const span = id.startsWith('person.') ? [[180, 900], [120, 600]] : [[90, 700], [1, 9]];
      let t = from; let i = 0;
      while (t < to) { rows.push({ s: opts[i % 2], lu: t / 1000 }); const [lo, hi] = span[i % 2]; t += (lo + r() * (hi - lo)) * 60e3; i++; }
      out[id] = rows;
      continue;
    }
    const binary = !s || /^(light|switch|binary_sensor|person|cover|lock|media_player|climate|device_tracker)\./.test(id);
    if (binary) {
      const opts = id.startsWith('person') || id.startsWith('device_tracker') ? ['home', 'not_home'] : id.startsWith('climate') ? ['heat', 'off'] : id.startsWith('cover') ? ['open', 'closed'] : id.startsWith('lock') ? ['locked', 'unlocked'] : id.startsWith('media') ? ['playing', 'idle', 'paused'] : ['on', 'off'];
      let t = from; let i = 0;
      while (t < to) { rows.push({ s: opts[i++ % opts.length], lu: t / 1000 }); t += (20 + r() * 240) * 60e3; }
    } else {
      const dense = id.includes('dense');
      const step = Math.max(dense ? 1000 : 60e3, (to - from) / (dense ? 5000 : 1500));
      for (let t = from; t <= to; t += step) {
        if (id.includes('gappy') && t > from + (to - from) * 0.42 && t < from + (to - from) * 0.58) continue;
        if (id.includes('one_point') && t < to - 3600e3) continue;
        rows.push({ s: value(id, t, r).toFixed(2), lu: t / 1000 });
      }
      if (id.includes('one_point')) rows.splice(1);
      if (id.includes('unavailable')) rows.splice(40, 20, { s: 'unavailable', lu: (from + 40 * step) / 1000 });
    }
    out[id] = rows;
  }
  return out;
}

export function fakeStatistics(ids, from, to, period) {
  const ms = { '5minute': 300e3, hour: 3600e3, day: 86400e3, week: 7 * 86400e3, month: 30 * 86400e3 }[period] || 3600e3;
  const out = {};
  for (const id of ids) {
    const r = rng(hash(id));
    const rows = [];
    if (id.includes('nodata')) { out[id] = []; continue; }
    if (isEstats(id)) { out[id] = estatsRows(id, from, to, period); continue; }
    if (id.includes('pattern')) {
      const hours = Math.max(1, Math.round(ms / 3600e3));
      const daily = ms >= 86400e3;
      let n = 0;
      for (let t = daily ? localMidnight(from) : Math.floor(from / ms) * ms; t < to; t = daily ? localMidnight(t + 1.5 * 86400e3) : t + ms, n++) {
        if (daily && n % 23 === 5) continue; // a day with no statistics
        let w = 0;
        for (let k = 0; k < Math.min(hours, 24); k++) w += patternAt(t + k * 3600e3) * (0.92 + r() * 0.16);
        const v = w / Math.min(hours, 24);
        rows.push({ start: t, end: t + ms, mean: v, min: v * 0.6, max: v * 1.6, sum: v, state: v, change: id.includes('energy') ? w / 1000 : 0 });
      }
      out[id] = rows;
      continue;
    }
    let sum = 0;
    for (let t = Math.floor(from / ms) * ms; t < to; t += ms) {
      const v = value(id, t, r);
      const cumulative = id.includes('energy') || id.includes('import') || id.includes('export');
      const change = cumulative ? Math.max(0, v - value(id, t - ms, rng(hash(id)))) : 0;
      sum += cumulative ? Math.abs(0.4 + r() * 0.8) * (ms / 3600e3) : 0;
      rows.push({ start: t, end: t + ms, mean: v, min: v * 0.85, max: v * 1.15, sum, state: v, change: cumulative ? Math.abs(0.4 + r() * 0.8) * (ms / 3600e3) : change });
    }
    out[id] = rows;
  }
  return out;
}

// the health family brings its own phones and entities: merged into the household registry
const mergeRegistry = (a, b) => ({ ...a, devices: { ...a.devices, ...b.devices }, entities: { ...a.entities, ...b.entities } });

export function makeHass({ dark = true, states = householdStates(), language = 'en' } = {}) {
  const calls = [];
  const subs = new Map();
  const hass = {
    states,
    themes: { darkMode: dark, theme: 'default' },
    user: { id: 'u1', name: 'Tester', is_admin: true },
    language,
    locale: { language, number_format: 'language', time_format: '24' },
    config: { unit_system: { temperature: '°C', length: 'km' }, time_zone: 'Europe/Bucharest', currency: 'EUR' },
    ...mergeRegistry(householdAreas(), healthRegistry()),
    calls,
    async callService(domain, service, data = {}, target = {}) {
      calls.push({ domain, service, data, target });
      if (domain === 'persistent_notification' && service === 'dismiss') window.__fakeNotify?.remove(data.notification_id);
      const id = [].concat(target.entity_id || data.entity_id || [])[0];
      const cur = (window.__fake?.hass ?? hass).states[id];
      if (id && cur) {
        let next = cur;
        if (service === 'turn_off') next = { ...cur, state: 'off' };
        else if (domain === 'scene' && service === 'turn_on') next = { ...cur, state: new Date().toISOString() };
        else if (domain === 'script' && service === 'turn_on') next = { ...cur, state: 'on', attributes: { ...cur.attributes, last_triggered: new Date().toISOString() } };
        else if (service === 'turn_on') next = { ...cur, state: 'on', attributes: { ...cur.attributes, ...(data.brightness_pct !== undefined ? { brightness: Math.round(data.brightness_pct * 2.55) } : {}) } };
        else if (service === 'toggle') next = { ...cur, state: cur.state === 'on' ? 'off' : 'on' };
        else if (service === 'set_temperature' && data.temperature !== undefined) next = { ...cur, attributes: { ...cur.attributes, temperature: data.temperature } };
        else if (service === 'set_humidity' && data.humidity !== undefined) next = { ...cur, attributes: { ...cur.attributes, humidity: data.humidity } };
        else if (service === 'set_mode' && data.mode !== undefined) next = { ...cur, attributes: { ...cur.attributes, mode: data.mode } };
        if (next !== cur) window.__fake?.apply(id, { ...next, last_changed: new Date().toISOString() });
      }
    },
    async callWS(msg) {
      calls.push({ ws: msg.type, msg });
      if (msg.type === 'history/history_during_period') return fakeHistory(msg.entity_ids, Date.parse(msg.start_time), Date.parse(msg.end_time), states);
      if (msg.type === 'recorder/statistics_during_period') return fakeStatistics(msg.statistic_ids, Date.parse(msg.start_time), Date.parse(msg.end_time), msg.period);
      if (msg.type === 'recorder/get_statistics_metadata') return msg.statistic_ids.map((id) => ({ statistic_id: id, display_unit_of_measurement: states[id]?.attributes.unit_of_measurement, has_sum: /energy|import|export/.test(id) }));
      if (msg.type === 'doshy/card_defaults') return window.__fakeDefaults ?? {};
      if (msg.type === 'energy/get_prefs' && /^eflow/.test(new URLSearchParams(location.search).get('prefs') ?? '')) return eflowPrefs(new URLSearchParams(location.search).get('prefs'));
      if (msg.type === 'energy/get_prefs' && new URLSearchParams(location.search).get('prefs') === 'estats') return estatsPrefs();
      if (msg.type === 'energy/get_prefs') return { energy_sources: [{ type: 'solar', stat_energy_from: 'sensor.solar_energy' }, { type: 'grid', flow_from: [{ stat_energy_from: 'sensor.grid_import', entity_energy_price: null, number_energy_price: 0.27 }], flow_to: [{ stat_energy_to: 'sensor.grid_export', number_energy_price: 0.08 }] }, { type: 'battery', stat_energy_from: 'sensor.battery_power', stat_energy_to: 'sensor.battery_power' }], device_consumption: [{ stat_consumption: 'sensor.heat_pump_power' }, { stat_consumption: 'sensor.dryer_power' }, { stat_consumption: 'sensor.ev_power' }] };
      if (msg.type === 'weather/subscribe_forecast') return {};
      throw new Error(`fake hass: unsupported ${msg.type}`);
    },
    connection: {
      async subscribeMessage(cb, msg) {
        calls.push({ ws: msg.type, msg });
        if (msg.type === 'persistent_notification/subscribe') {
          const list = window.__fakeNotifications ?? { n1: { notification_id: 'n1', title: 'Update available', message: 'Home Assistant **2026.12** can be installed.', created_at: new Date(now() - 40 * 60e3).toISOString() }, n2: { notification_id: 'n2', title: null, message: 'Backup finished: [open backups](/config/backup)', created_at: new Date(now() - 5 * 3600e3).toISOString() } };
          window.__fakeNotify = {
            add(n) { list[n.notification_id] = n; cb({ type: 'added', notifications: { [n.notification_id]: n } }); },
            remove(id) { const n = list[id]; delete list[id]; if (n) cb({ type: 'removed', notifications: { [id]: n } }); },
          };
          setTimeout(() => cb({ type: 'current', notifications: list }), 10);
        }
        if (msg.type === 'render_template') setTimeout(() => cb({ result: `JINJA[${msg.template}]` }), 30);
        if (msg.type === 'weather/subscribe_forecast') {
          const days = Array.from({ length: 7 }, (_, i) => ({ datetime: new Date(now() + i * 86400e3).toISOString(), temperature: 18 + Math.round(4 * Math.sin(i)), templow: 9 + i % 3, condition: ['sunny', 'partlycloudy', 'rainy', 'cloudy', 'sunny', 'lightning-rainy', 'snowy'][i], precipitation: i % 3 ? 2.4 : 0 }));
          const hourly = Array.from({ length: 24 }, (_, i) => ({ datetime: new Date(now() + i * 3600e3).toISOString(), temperature: 14 + Math.round(5 * Math.sin(i / 4)), condition: i % 5 ? 'cloudy' : 'sunny', precipitation: i % 7 ? 0 : 0.6 }));
          setTimeout(() => cb({ type: msg.forecast_type, forecast: msg.forecast_type === 'hourly' ? hourly : days }), 20);
        }
        return () => { calls.push({ ws: 'unsubscribe', of: msg.type, entity: msg.entity_id, forecast_type: msg.forecast_type }); };
      },
    },
  };
  return hass;
}
