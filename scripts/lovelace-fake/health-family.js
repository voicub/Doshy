// Fake entities for the doshy-health card (scripts/lovelace-fake/scenarios/health.js): SYNTHETIC people and sensors only, values made up here, nothing from a real home. Added to the
// household by fake-hass.js together with the matching registry (hass.entities, hass.devices) and deterministic history. Never talks to Home Assistant.
//   person.ioana  full Apple Health sensors (Companion app) plus the motion sensors
//   person.radu   owner-like: only the motion and pedometer sensors, second phone with `_2` ids unavailable
//   person.mara   a phone whose health sensors are all unavailable
//   person.vlad   no phone, vendor style sensors (Withings, Oura, Garmin) that need a manual mapping
//   person.tom    nothing at all

/** [suffix, state, unit, device_class, friendly name] of the Apple Health sensors of the full phone */
const FULL = [
  ['health_steps', '7412', 'steps', null, 'Steps'],
  ['walking_running_distance', '5.61', 'km', 'distance', 'Walking and running distance'],
  ['flights_climbed', '9', 'floors', null, 'Flights climbed'],
  ['exercise_time', '31', 'min', 'duration', 'Exercise time'],
  ['active_energy', '412', 'kcal', null, 'Active energy'],
  ['resting_energy', '1105', 'kcal', null, 'Resting energy'],
  ['heart_rate', '72', 'bpm', null, 'Heart rate'],
  ['resting_heart_rate', '58', 'bpm', null, 'Resting heart rate'],
  ['heart_rate_variability', '46', 'ms', null, 'Heart rate variability'],
  ['sleep_duration', '441', 'min', 'duration', 'Sleep duration'],
  ['deep_sleep', '74', 'min', 'duration', 'Deep sleep'],
  ['core_sleep', '262', 'min', 'duration', 'Core sleep'],
  ['rem_sleep', '88', 'min', 'duration', 'REM sleep'],
  ['awake', '17', 'min', 'duration', 'Awake'],
  ['weight', '61.8', 'kg', 'weight', 'Weight'],
  ['blood_oxygen', '97', '%', null, 'Blood oxygen'],
  ['respiratory_rate', '14.5', 'breaths/min', null, 'Respiratory rate'],
  ['move_goal', '520', 'kcal', null, 'Move goal'],
];

export function healthFamilyStates(st) {
  const out = [];
  const person = (id, name, source) =>
    out.push(st(`person.${id}`, 'home', { friendly_name: name, source, entity_picture: '' }));
  person('ioana', 'Ioana', 'device_tracker.ioanas_iphone');
  person('radu', 'Radu', 'device_tracker.radus_iphone');
  person('mara', 'Mara', 'device_tracker.maras_iphone');
  person('vlad', 'Vlad');
  person('tom', 'Tom');
  for (const [id, name] of [
    ['ioanas_iphone', 'Ioana iPhone'],
    ['radus_iphone', 'Radu iPhone'],
    ['maras_iphone', 'Mara iPhone'],
  ])
    out.push(st(`device_tracker.${id}`, 'home', { friendly_name: name, source_type: 'gps' }));

  for (const [suffix, state, unit, dc, name] of FULL)
    out.push(
      st(`sensor.ioanas_iphone_${suffix}`, state, {
        friendly_name: `Ioana iPhone ${name}`,
        unit_of_measurement: unit,
        ...(dc ? { device_class: dc } : {}),
        state_class: 'measurement',
      }),
    );
  out.push(
    st('sensor.ioanas_iphone_activity', 'Walking', {
      friendly_name: 'Ioana iPhone Activity',
      confidence: 'High',
      types: ['Walking'],
    }),
  );
  out.push(
    st('sensor.ioanas_iphone_battery_level', '64', {
      friendly_name: 'Ioana iPhone Battery level',
      unit_of_measurement: '%',
      device_class: 'battery',
    }),
  );

  // owner-like: motion sensors only
  const radu = (s, state, attrs) =>
    out.push(
      st(`sensor.radus_iphone_${s}`, state, {
        friendly_name: `Radu iPhone ${s.replace(/_/g, ' ')}`,
        ...attrs,
      }),
    );
  radu('steps', '4210', { unit_of_measurement: 'steps', state_class: 'total_increasing' });
  radu('distance', '3120', { unit_of_measurement: 'm', device_class: 'distance' });
  radu('floors_ascended', '4', { unit_of_measurement: 'floors' });
  radu('floors_descended', '3', { unit_of_measurement: 'floors' });
  radu('activity', 'Stationary', { confidence: 'High' });
  radu('current_cadence', '0', { unit_of_measurement: 'steps/s' });
  radu('average_active_pace', '1.3', { unit_of_measurement: 'm/s' });
  radu('battery_level', '31', { unit_of_measurement: '%', device_class: 'battery' });
  radu('steps_2', 'unavailable', { unit_of_measurement: 'steps' });

  // a phone whose health sensors are all unavailable
  for (const s of ['health_steps', 'heart_rate', 'sleep_duration', 'weight'])
    out.push(
      st(`sensor.maras_iphone_${s}`, 'unavailable', {
        friendly_name: `Mara iPhone ${s}`,
        unit_of_measurement:
          s === 'weight'
            ? 'kg'
            : s === 'heart_rate'
              ? 'bpm'
              : s === 'sleep_duration'
                ? 'min'
                : 'steps',
      }),
    );

  // vendor style sensors without a phone: found by name, or mapped by hand
  out.push(
    st('sensor.withings_weight', '78.4', {
      friendly_name: 'Withings weight',
      unit_of_measurement: 'kg',
      device_class: 'weight',
    }),
  );
  out.push(st('sensor.oura_sleep_score', '81', { friendly_name: 'Oura sleep score' }));
  out.push(
    st('sensor.garmin_resting_heart_rate', '54', {
      friendly_name: 'Garmin resting heart rate',
      unit_of_measurement: 'bpm',
    }),
  );
  return out;
}

const hashOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const titleOf = (slug) => slug.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * A synthetic iPhone with the FULL Apple Health sensor set for each person (object ids like `anna`): `{ states, registry }`, where `states` is a list of the tracker, the sensors
 * and the battery (the caller points each person's `source` attribute at `device_tracker.<slug>_iphone`) and `registry` is `{ devices, entities }` linking them.
 * Values are the ioana ones nudged by a hash of the slug, so two people do not look the same.
 */
export function healthPhonesFor(personObjectIds, st) {
  const states = [];
  const devices = {};
  const entities = {};
  for (const slug of personObjectIds) {
    const phone = `${slug}_iphone`;
    const nice = `${titleOf(slug)} iPhone`;
    const dev = `dev_${phone}`;
    const nudge = 0.85 + 0.3 * ((hashOf(slug) % 100) / 100);
    devices[dev] = { id: dev, name: nice };
    const add = (id) => (entities[id] = { entity_id: id, device_id: dev, platform: 'mobile_app' });
    states.push(st(`device_tracker.${phone}`, 'home', { friendly_name: nice, source_type: 'gps' }));
    add(`device_tracker.${phone}`);
    for (const [suffix, state, unit, dc, name] of FULL) {
      const base = Number(state);
      const v = suffix === 'weight' ? base + (hashOf(slug) % 20) : base * nudge;
      const shown = Number.isInteger(base)
        ? String(Math.round(v))
        : v.toFixed(state.split('.')[1].length);
      states.push(
        st(`sensor.${phone}_${suffix}`, shown, {
          friendly_name: `${nice} ${name}`,
          unit_of_measurement: unit,
          ...(dc ? { device_class: dc } : {}),
          state_class: 'measurement',
        }),
      );
      add(`sensor.${phone}_${suffix}`);
    }
    states.push(
      st(`sensor.${phone}_activity`, 'Walking', {
        friendly_name: `${nice} Activity`,
        confidence: 'High',
        types: ['Walking'],
      }),
    );
    states.push(
      st(`sensor.${phone}_battery_level`, String(30 + (hashOf(slug) % 60)), {
        friendly_name: `${nice} Battery level`,
        unit_of_measurement: '%',
        device_class: 'battery',
      }),
    );
    add(`sensor.${phone}_activity`);
    add(`sensor.${phone}_battery_level`);
  }
  return { states, registry: { devices, entities } };
}

/** registry pieces merged into the fake hass: the phones' devices and the entities that belong to them */
export function healthRegistry() {
  const devices = {
    dev_ioana: { id: 'dev_ioana', name: 'Ioana iPhone' },
    dev_radu: { id: 'dev_radu', name: 'Radu iPhone' },
    dev_mara: { id: 'dev_mara', name: 'Mara iPhone' },
  };
  const entities = {};
  const add = (entity_id, device_id) => (entities[entity_id] = { entity_id, device_id });
  for (const [suffix] of FULL) add(`sensor.ioanas_iphone_${suffix}`, 'dev_ioana');
  for (const s of ['activity', 'battery_level']) add(`sensor.ioanas_iphone_${s}`, 'dev_ioana');
  add('device_tracker.ioanas_iphone', 'dev_ioana');
  for (const s of [
    'steps',
    'distance',
    'floors_ascended',
    'floors_descended',
    'activity',
    'current_cadence',
    'average_active_pace',
    'battery_level',
    'steps_2',
  ])
    add(`sensor.radus_iphone_${s}`, 'dev_radu');
  add('device_tracker.radus_iphone', 'dev_radu');
  for (const s of ['health_steps', 'heart_rate', 'sleep_duration', 'weight'])
    add(`sensor.maras_iphone_${s}`, 'dev_mara');
  add('device_tracker.maras_iphone', 'dev_mara');
  return { devices, entities };
}

const DAY = 86400e3;
const localMidnight = (t) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};
const dayN = (t) => Math.floor(localMidnight(t) / DAY);
const wobble = (n, k) => Math.sin(n * 12.9898 + k * 78.233);

/** True for the ids whose history this file makes (`fakeHistory` asks first). */
export const isHealthId = (id) =>
  /^sensor\.[a-z0-9_]+_iphone_/.test(id) && !id.endsWith('_2') && !/battery/.test(id);

/** Daily rhythm values: counters rise through the day and reset at midnight, readings follow a daily curve, sleep and weight change once a day. */
export function healthValue(id, t) {
  const day = dayN(t);
  const hours = (t - localMidnight(t)) / 3600e3;
  const rise = Math.min(1, Math.max(0, (hours - 6.5) / 14)) ** 0.9;
  const k = id.length;
  const kind = id.replace(/^sensor\.[a-z0-9_]+?_iphone_/, '');
  const dayScale = 0.75 + 0.5 * ((wobble(day, k) + 1) / 2);
  switch (kind) {
    case 'health_steps':
      return Math.round(9800 * dayScale * rise);
    case 'steps':
      return Math.round(6400 * dayScale * rise);
    case 'walking_running_distance':
      return +(7.4 * dayScale * rise).toFixed(2);
    case 'distance':
      return Math.round(4800 * dayScale * rise);
    case 'flights_climbed':
      return Math.round(12 * dayScale * rise);
    case 'floors_ascended':
      return Math.round(8 * dayScale * rise);
    case 'exercise_time':
      return Math.round(42 * dayScale * rise);
    case 'active_energy':
      return Math.round(520 * dayScale * rise);
    case 'resting_energy':
      return Math.round(1650 * rise);
    case 'heart_rate':
      return Math.round(
        66 + 20 * Math.max(0, Math.sin(((hours - 6) / 16) * Math.PI)) + 8 * wobble(t / 600e3, k),
      );
    case 'resting_heart_rate':
      return Math.round(57 + 3 * wobble(day, k));
    case 'heart_rate_variability':
      return Math.round(46 + 9 * wobble(day, k + 1));
    case 'sleep_duration':
      return Math.round(425 + 55 * wobble(day, k));
    case 'deep_sleep':
      return Math.round(72 + 14 * wobble(day, k + 2));
    case 'core_sleep':
      return Math.round(255 + 30 * wobble(day, k + 3));
    case 'rem_sleep':
      return Math.round(86 + 16 * wobble(day, k + 4));
    case 'awake':
      return Math.round(16 + 8 * wobble(day, k + 5));
    case 'weight':
      return +(61.8 - day * 0 + 0.4 * wobble(Math.floor(day / 3), k)).toFixed(1);
    case 'blood_oxygen':
      return Math.round(97 + wobble(day, k));
    case 'respiratory_rate':
      return +(14.5 + wobble(day, k)).toFixed(1);
    default:
      return 1;
  }
}
