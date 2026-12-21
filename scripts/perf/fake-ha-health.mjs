// SYNTHETIC health data for the fake Home Assistant (`node scripts/perf/fake-ha.mjs --health`): a few people with phones, Apple Health style sensors with daily curves and a 30 day history,
// unavailable sensors, a pedometer-only person (like the owner's real house), a person with nothing, and vendor sensors with nobody's name in them.
// Every number comes from a formula here; none is a real reading. Used by the Health panel and the native card for screenshots and tests.
import { u01 } from './fake-ha-fixtures.mjs';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (t) => new Date(t).toISOString();
const smooth = (x) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** Local hour of day (0..24) and the local day number of a moment: curves follow the clock the browser shows. */
const hourOf = (t) => {
  const d = new Date(t);
  return d.getHours() + d.getMinutes() / 60;
};
const dayOf = (t) => {
  const d = new Date(t);
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY);
};
const dayRand = (key, t) => u01(`${key}:${dayOf(t)}`);

/** Steps since local midnight: a daily peak between 3,000 and 12,000 reached through the day. */
const steps = (who) => (t) =>
  Math.round((3000 + dayRand(`${who}steps`, t) * 9000) * smooth((hourOf(t) - 6.5) / 13));
const night = (who, t) => {
  // the night shown from 07:00 of a day until 07:00 of the next one
  const shifted = hourOf(t) < 7 ? t - DAY : t;
  return 360 + Math.round(dayRand(`${who}sleep`, shifted) * 140);
};

const heart = (who) => (t) => {
  const h = hourOf(t);
  const noise = (u01(`${who}hr${Math.floor(t / (5 * MIN))}`) - 0.5) * 6;
  const base = h < 6.5 ? 54 : 64 + 9 * Math.sin(((h - 9) / 24) * 2 * Math.PI);
  const workout = h >= 18 && h < 18.75 ? 62 + 20 * Math.sin(((h - 18) / 0.75) * Math.PI) : 0;
  return Math.round(base + workout + noise);
};

/** One sensor of a phone: id suffix, friendly name, unit, device class and the curve (a function of the time). */
const SENSORS = (who, suffix) =>
  [
    ['health_steps', 'Steps', 'steps', null, steps(who)],
    [
      'walking_running_distance',
      'Walking and running distance',
      'km',
      'distance',
      (t) => Math.round(steps(who)(t) * 0.78) / 1000,
    ],
    ['active_energy', 'Active energy', 'kcal', null, (t) => Math.round(steps(who)(t) * 0.045)],
    ['resting_energy', 'Resting energy', 'kcal', null, (t) => Math.round((hourOf(t) / 24) * 1600)],
    ['flights_climbed', 'Flights climbed', 'floors', null, (t) => Math.round(steps(who)(t) / 1300)],
    [
      'exercise_time',
      'Exercise time',
      'min',
      null,
      (t) => Math.min(60, Math.round(steps(who)(t) / 250)),
    ],
    [
      'stand_hours',
      'Stand hours',
      'h',
      null,
      (t) => Math.min(12, Math.floor(Math.max(0, hourOf(t) - 7) * 0.9)),
    ],
    ['heart_rate', 'Heart rate', 'bpm', null, heart(who)],
    [
      'resting_heart_rate',
      'Resting heart rate',
      'bpm',
      null,
      (t) => Math.round(54 + (4 * (((dayOf(t) % 12) + 12) % 12)) / 12 + dayRand(`${who}rhr`, t)),
    ],
    [
      'heart_rate_variability',
      'Heart rate variability',
      'ms',
      null,
      (t) => 42 + Math.round(dayRand(`${who}hrv`, t) * 18),
    ],
    ['blood_oxygen', 'Blood oxygen', '%', null, (t) => 96 + Math.round(dayRand(`${who}o2`, t) * 2)],
    [
      'respiratory_rate',
      'Respiratory rate',
      'breaths/min',
      null,
      (t) => 14 + Math.round(dayRand(`${who}rr`, t) * 2),
    ],
    ['sleep_duration', 'Sleep duration', 'min', null, (t) => night(who, t)],
    ['in_bed', 'In bed', 'min', null, (t) => Math.round(night(who, t) * 1.08)],
    ['awake', 'Awake', 'min', null, (t) => Math.round(night(who, t) * 0.08)],
    ['deep_sleep', 'Deep sleep', 'min', null, (t) => Math.round(night(who, t) * 0.16)],
    ['rem_sleep', 'REM sleep', 'min', null, (t) => Math.round(night(who, t) * 0.22)],
    [
      'core_sleep',
      'Core sleep',
      'min',
      null,
      (t) => night(who, t) - Math.round(night(who, t) * 0.16) - Math.round(night(who, t) * 0.22),
    ],
    [
      'weight',
      'Weight',
      'kg',
      'weight',
      (t) => Math.round((72 + 0.5 * Math.sin(dayOf(t) / 9)) * 10) / 10,
    ],
    ['body_fat_percentage', 'Body fat percentage', '%', null, () => 18.2],
    ['move_goal', 'Move goal', 'kcal', null, () => 520],
    ['exercise_goal', 'Exercise goal', 'min', null, () => 30],
    ['stand_goal', 'Stand goal', 'h', null, () => 12],
    [
      'battery_level',
      'Battery level',
      '%',
      'battery',
      (t) => 40 + Math.round(45 * smooth(1 - hourOf(t) / 24)),
    ],
  ].map(([name, label, unit, cls, fn]) => ({
    id: `${who}_${name}${suffix}`,
    label,
    unit,
    cls,
    fn,
  }));

const PEDOMETER = (who, suffix) =>
  [
    ['steps', 'Steps', 'steps', steps(`${who}ped`)],
    ['distance', 'Distance', 'm', (t) => Math.round(steps(`${who}ped`)(t) * 0.78)],
    [
      'floors_ascended',
      'Floors ascended',
      'floors',
      (t) => Math.round(steps(`${who}ped`)(t) / 1300),
    ],
  ].map(([name, label, unit, fn]) => ({
    id: `${who}_${name}${suffix}`,
    label,
    unit,
    cls: null,
    fn,
  }));

export function addHealth(home) {
  let n = 90000;
  const now = Date.now();
  const spec = (id, domain, name, extra = {}) => ({
    id,
    domain,
    name,
    n: n++,
    options: null,
    device: null,
    area: null,
    deviceClass: undefined,
    kind: null,
    ...extra,
  });
  const add = (s, state, attributes, at = now - 4 * MIN) => {
    home.specs.push(s);
    home.states.set(s.id, {
      entity_id: s.id,
      state,
      attributes: { friendly_name: s.name, ...attributes },
      last_changed: iso(at),
      last_updated: iso(at),
      context: { id: `01HEALTH${s.n}` },
    });
  };
  const addSensor = (s, who, { unavailable = false } = {}) => {
    const sp = spec(`sensor.${s.id}`, 'sensor', `${who} ${s.label}`, {
      kind: unavailable ? null : 'health',
      fn: s.fn,
      deviceClass: s.cls ?? undefined,
    });
    add(sp, unavailable ? 'unavailable' : String(s.fn(now)), {
      unit_of_measurement: s.unit,
      state_class: 'measurement',
      ...(s.cls ? { device_class: s.cls } : {}),
    });
    if (!unavailable) home.statIds.push(sp.id);
    return sp;
  };

  // nobody from the generic fake home: the health people replace them
  home.specs = home.specs.filter((s) => s.domain !== 'person');
  for (const id of [...home.states.keys()]) if (id.startsWith('person.')) home.states.delete(id);
  const person = (slug, name, trackers) => {
    const sp = spec(`person.${slug}`, 'person', name, { global: true });
    add(sp, 'home', {
      device_trackers: trackers,
      source: trackers[0],
      latitude: 44.43,
      longitude: 26.1,
      gps_accuracy: 20,
    });
    return sp;
  };
  const tracker = (id, name) =>
    add(spec(`device_tracker.${id}`, 'device_tracker', name), 'home', { source_type: 'gps' });

  // Voicu: Apple Health, pedometer and battery on one registry device; everything has a _2 like an app that was added twice
  person('voicu_babiciu', 'Voicu Babiciu', ['device_tracker.voicus_iphone_2']);
  tracker('voicus_iphone_2', "Voicu's iPhone");
  const voicu = [...SENSORS('voicus_iphone', '_2'), ...PEDOMETER('voicus_iphone', '_2')];
  const voicuSpecs = voicu.map((s) => addSensor(s, 'Voicu'));
  add(
    spec('sensor.voicus_iphone_activity_2', 'sensor', "Voicu's iPhone Activity", {
      options: ['Stationary', 'Walking', 'Stationary', 'Walking', 'Cycling'],
    }),
    'Walking',
    {},
  );
  add(
    spec(
      'sensor.voicus_iphone_last_update_trigger_2',
      'sensor',
      "Voicu's iPhone Last Update Trigger",
    ),
    'Background Fetch',
    {},
  );
  home.devices.push({
    id: 'dev_voicu_phone',
    name: "Voicu's iPhone",
    area_id: null,
    manufacturer: 'Apple',
    model: 'iPhone',
    disabled_by: null,
  });
  const registered = [
    'device_tracker.voicus_iphone_2',
    'sensor.voicus_iphone_activity_2',
    'sensor.voicus_iphone_last_update_trigger_2',
    ...voicuSpecs.map((s) => s.id),
  ];
  for (const id of registered)
    home.registry.push({
      entity_id: id,
      id: u01(id).toString(16).slice(2, 34),
      device_id: 'dev_voicu_phone',
      area_id: null,
      platform: 'mobile_app',
      name: null,
      original_name: id,
      device_class: null,
      original_device_class: null,
      disabled_by: null,
      hidden_by: null,
      entity_category: null,
      unique_id: `h-${id}`,
      labels: [],
      options: {},
    });

  // Szilvia: the owner's case, a phone whose pedometer says nothing and whose Health sensors were never turned on
  person('szilvia_deak', 'Szilvia Deak', ['device_tracker.szilvia_szabinas_iphone']);
  tracker('szilvia_szabinas_iphone', "Szilvia Szabina's iPhone");
  for (const s of PEDOMETER('szilvia_szabinas_iphone', ''))
    addSensor(s, 'Szilvia', { unavailable: true });
  add(
    spec('sensor.szilvia_szabinas_iphone_activity', 'sensor', "Szilvia's iPhone Activity"),
    'unavailable',
    {},
  );
  addSensor(
    SENSORS('szilvia_szabinas_iphone', '').find((s) => s.id.endsWith('battery_level')),
    'Szilvia',
  );

  // Ana: pedometer only, and it works (partial data)
  person('ana_pop', 'Ana Pop', ['device_tracker.anas_iphone']);
  tracker('anas_iphone', "Ana's iPhone");
  for (const s of PEDOMETER('anas_iphone', '')) addSensor(s, 'Ana');
  add(
    spec('sensor.anas_iphone_activity', 'sensor', "Ana's iPhone Activity", {
      options: ['Stationary', 'Walking', 'Running'],
    }),
    'Running',
    {},
  );
  addSensor(
    SENSORS('anas_iphone', '').find((s) => s.id.endsWith('battery_level')),
    'Ana',
  );

  // a pet: nothing
  person('heimdall', 'Heimdall', []);

  // vendor sensors with nobody's name in them: offered, never assigned
  addSensor(
    { id: 'withings_weight', label: 'Weight', unit: 'kg', cls: 'weight', fn: () => 64.2 },
    'Withings',
  );
  addSensor(
    {
      id: 'oura_sleep_score',
      label: 'Sleep score',
      unit: null,
      cls: null,
      fn: (t) => 70 + Math.round(dayRand('oura', t) * 20),
    },
    'Oura',
  );
  return home;
}
