import { describe, expect, test } from 'vitest';
import {
  candidatesFor,
  discoverHealth,
  missingMetrics,
  peopleIn,
  trackersOf,
} from '@/features/health/domain/health-discovery.utils';
import type { HealthDiscovery } from '@/features/health/domain/health.model';
import { parseObjectId } from '@/features/health/domain/health-entity.utils';
import { appleHealth, ownerHouse, st, states } from '@test/features/health/health.fixture';

const byPerson = (d: HealthDiscovery, id: string) => {
  const p = d.people.find((x) => x.person.entity === id);
  if (!p) throw new Error(`no ${id}`);
  return p;
};
const entityOf = (d: HealthDiscovery, person: string, metric: string) =>
  Object.entries(byPerson(d, person).metrics).find(([k]) => k === metric)?.[1]?.entity;

describe('object id parsing', () => {
  test.each([
    ['voicus_iphone_health_steps', 'steps', 'voicus_iphone', 1],
    ['voicus_iphone_steps_2', 'steps', 'voicus_iphone', 2],
    ['x_resting_heart_rate', 'resting_heart_rate', 'x', 1],
    ['x_heart_rate', 'heart_rate', 'x', 1],
    ['x_heart_rate_variability', 'hrv', 'x', 1],
    ['x_walking_heart_rate_average', 'walking_heart_rate', 'x', 1],
    ['x_basal_body_temperature', 'basal_temperature', 'x', 1],
    ['x_floors_ascended', 'floors', 'x', 1],
    ['x_flights_climbed', 'floors', 'x', 1],
    ['x_core_sleep', 'sleep_core', 'x', 1],
    ['x_blood_oxygen', 'spo2', 'x', 1],
    ['steps', 'steps', '', 1],
  ])('%s is %s', (obj, metric, prefix, index) => {
    expect(parseObjectId(obj)).toMatchObject({ metric, prefix, index });
  });

  test('a name that only contains a metric word is not a match', () => {
    expect(parseObjectId('x_steps_per_minute_target')).toBeNull();
    expect(parseObjectId('kitchen_temperature')).toBeNull();
    expect(parseObjectId('x_floors_descended')).toBeNull();
  });
});

describe('the owner house (Companion app motion sensors, two phones, a pet)', () => {
  const d = discoverHealth(ownerHouse());

  test('the first phone follows the person through the tracker name, with the _2 index', () => {
    const p = byPerson(d, 'person.voicu_babiciu');
    expect(p.trackers).toEqual(['device_tracker.voicus_iphone_2']);
    expect(Object.keys(p.metrics).sort()).toEqual(
      ['activity', 'battery', 'cadence', 'distance', 'floors', 'pace', 'steps'].sort(),
    );
    expect(p.metrics.steps).toMatchObject({
      entity: 'sensor.voicus_iphone_steps_2',
      scope: 'tracker',
      confidence: 'high',
      available: true,
    });
    expect(p.metrics.pace?.entity).toBe('sensor.voicus_iphone_average_active_pace');
  });

  test('the second phone is found even though its sensors are unavailable', () => {
    const p = byPerson(d, 'person.szilvia_deak');
    expect(p.metrics.steps).toMatchObject({
      entity: 'sensor.szilvia_szabinas_iphone_steps',
      available: false,
      scope: 'tracker',
    });
    expect(p.metrics.battery?.available).toBe(true);
  });

  test('the pet has nothing, and every metric is reported missing', () => {
    const p = byPerson(d, 'person.heimdall');
    expect(Object.keys(p.metrics)).toEqual([]);
    expect(missingMetrics(p, ['steps', 'sleep'])).toEqual(['steps', 'sleep']);
  });

  test('vendor sensors without a person in the name are offered, not assigned', () => {
    expect(d.unassigned.map((m) => m.entity).sort()).toEqual([
      'sensor.garmin_resting_heart_rate',
      'sensor.oura_sleep_score',
      'sensor.withings_weight',
    ]);
    expect(d.unassigned.every((m) => m.confidence === 'low')).toBe(true);
    for (const p of d.people) expect(p.metrics.weight).toBeUndefined();
  });

  test('the reason is a sentence and never carries a value', () => {
    const why = byPerson(d, 'person.voicu_babiciu').metrics.steps?.why ?? '';
    expect(why).toContain('steps');
    expect(why).not.toMatch(/4200/);
  });
});

describe('scoping', () => {
  test('the registry device of the phone ties sensors whose names say nothing about the phone', () => {
    const s = states(
      st('person.anna', 'home', { device_trackers: ['device_tracker.pixel'] }),
      st('device_tracker.pixel', 'home'),
      st('sensor.hc_one_health_connect_daily_steps', '100', { unit_of_measurement: 'steps' }),
    );
    const none = discoverHealth(s, undefined, [
      { entity: 'person.anna', name: 'Anna' },
      { entity: 'person.bob', name: 'Bob' },
    ]);
    expect(Object.keys(none.people[0].metrics)).toEqual([]);
    const d = discoverHealth(
      s,
      {
        devices: [{ id: 'd1', name: 'Pixel' }],
        entities: [
          { id: 'device_tracker.pixel', deviceId: 'd1' },
          { id: 'sensor.hc_one_health_connect_daily_steps', deviceId: 'd1' },
        ],
      },
      [
        { entity: 'person.anna', name: 'Anna' },
        { entity: 'person.bob', name: 'Bob' },
      ],
    );
    expect(d.people[0].metrics.steps).toMatchObject({ scope: 'device', confidence: 'high' });
  });

  test('a possessive device name starts with the person name (name prefix fallback)', () => {
    const s = states(
      st('person.voicu_babiciu', 'home', { friendly_name: 'Voicu Babiciu' }),
      st('person.ana_pop', 'away', { friendly_name: 'Ana Pop' }),
      st('sensor.voicus_iphone_health_steps', '10', { unit_of_measurement: 'steps' }),
    );
    const d = discoverHealth(s);
    expect(byPerson(d, 'person.ana_pop').metrics.steps).toBeUndefined();
    expect(byPerson(d, 'person.voicu_babiciu').metrics.steps).toMatchObject({
      scope: 'name',
      confidence: 'high',
    });
  });

  test('a shared first name is not enough to pick one of two people', () => {
    const s = states(
      st('person.anna_a', 'home', { friendly_name: 'Anna A' }),
      st('person.anna_b', 'home', { friendly_name: 'Anna B' }),
      st('sensor.annas_iphone_health_steps', '10', { unit_of_measurement: 'steps' }),
    );
    const d = discoverHealth(s);
    expect(d.people.flatMap((p) => Object.keys(p.metrics))).toEqual([]);
    expect(d.unassigned.map((m) => m.entity)).toEqual(['sensor.annas_iphone_health_steps']);
  });

  test('the friendly name or the device name can carry the person', () => {
    const s = states(
      st('person.ana_pop', 'home', { friendly_name: 'Ana Pop' }),
      st('person.dan', 'home', { friendly_name: 'Dan' }),
      st('sensor.scale_weight', '60', {
        unit_of_measurement: 'kg',
        friendly_name: 'Ana Scale weight',
      }),
      st('sensor.band_hrv', '50', { unit_of_measurement: 'ms' }),
    );
    const d = discoverHealth(s, {
      devices: [{ id: 'b', name: "Dan's band" }],
      entities: [{ id: 'sensor.band_hrv', deviceId: 'b' }],
    });
    expect(d.people[0].metrics.weight?.scope).toBe('friendly');
    expect(d.people[1].metrics.hrv?.scope).toBe('device-name');
  });

  test('a house with one person gets the vendor sensors, ranked lower', () => {
    const s = states(
      st('person.solo', 'home'),
      st('sensor.withings_weight', '70', { unit_of_measurement: 'kg' }),
      st('sensor.kitchen_battery_level', '50', { unit_of_measurement: '%' }),
    );
    const p = discoverHealth(s).people[0];
    expect(p.metrics.weight).toMatchObject({ scope: 'sole', confidence: 'medium' });
    expect(p.metrics.battery).toBeUndefined(); // somebody else's battery is not the phone's
  });
});

describe('ranking and units', () => {
  test('a reading beats a silent twin; with both readable the phone own _2 index wins', () => {
    const base = [
      st('person.v', 'home', { device_trackers: ['device_tracker.vp_2'] }),
      st('device_tracker.vp_2', 'home'),
    ];
    const silent = discoverHealth(
      states(
        ...base,
        st('sensor.vp_steps', 'unavailable', { unit_of_measurement: 'steps' }),
        st('sensor.vp_steps_2', '5', { unit_of_measurement: 'steps' }),
      ),
    );
    expect(silent.people[0].metrics.steps?.entity).toBe('sensor.vp_steps_2');
    const flipped = discoverHealth(
      states(
        ...base,
        st('sensor.vp_steps', '5', { unit_of_measurement: 'steps' }),
        st('sensor.vp_steps_2', 'unavailable', { unit_of_measurement: 'steps' }),
      ),
    );
    expect(flipped.people[0].metrics.steps?.entity).toBe('sensor.vp_steps');
    const both = discoverHealth(
      states(
        ...base,
        st('sensor.vp_steps', '5', { unit_of_measurement: 'steps' }),
        st('sensor.vp_steps_2', '6', { unit_of_measurement: 'steps' }),
      ),
    );
    expect(both.people[0].metrics.steps?.entity).toBe('sensor.vp_steps_2');
    expect(candidatesFor(both.people[0], 'steps')).toHaveLength(2);
  });

  test('health_steps (Apple Health) beats the pedometer steps of the same phone', () => {
    const s = states(
      st('person.v', 'home', { device_trackers: ['device_tracker.vp'] }),
      st('device_tracker.vp', 'home'),
      st('sensor.vp_steps', '5', { unit_of_measurement: 'steps' }),
      ...Object.values(appleHealth('vp')),
    );
    expect(discoverHealth(s).people[0].metrics.steps?.entity).toBe('sensor.vp_health_steps');
  });

  test('a unit that says it is something else drops the confidence', () => {
    const s = states(
      st('person.v', 'home', { device_trackers: ['device_tracker.vp'] }),
      st('device_tracker.vp', 'home'),
      st('sensor.vp_steps', '5', { unit_of_measurement: 'km' }),
    );
    expect(discoverHealth(s).people[0].metrics.steps?.confidence).toBe('low');
  });

  test('every Apple Health sensor of the Companion docs is found for the phone', () => {
    const s = states(
      st('person.v', 'home', { device_trackers: ['device_tracker.vp'] }),
      st('device_tracker.vp', 'home'),
      ...Object.values(appleHealth('vp')),
    );
    const p = discoverHealth(s).people[0];
    expect(Object.keys(p.metrics).sort()).toEqual(
      [
        'active_energy',
        'awake',
        'distance',
        'exercise',
        'exercise_goal',
        'floors',
        'heart_rate',
        'hrv',
        'move_goal',
        'resting_heart_rate',
        'sleep',
        'sleep_core',
        'sleep_deep',
        'sleep_rem',
        'spo2',
        'steps',
        'weight',
      ].sort(),
    );
    expect(Object.values(p.metrics).every((m) => m?.confidence === 'high')).toBe(true);
  });

  test('a sensor with an odd name is found by its friendly name only, at low confidence', () => {
    const s = states(
      st('person.vera', 'home', { friendly_name: 'Vera' }),
      st('sensor.band_xyz', '5', {
        friendly_name: 'Vera resting heart rate',
        unit_of_measurement: 'bpm',
      }),
      st('sensor.band_abc', '5', { friendly_name: 'Vera heart rate', unit_of_measurement: 'kg' }),
    );
    const p = discoverHealth(s).people[0];
    expect(p.metrics.resting_heart_rate).toMatchObject({
      entity: 'sensor.band_xyz',
      scope: 'friendly',
      confidence: 'low',
    });
    expect(p.metrics.heart_rate).toBeUndefined(); // the unit says it is not a heart rate
  });
});

describe('Health Auto Export (hae.* states and the hae_ingest integration)', () => {
  test('hae.<automation>_<metric> belongs to the person the automation is named after', () => {
    const s = states(
      st('person.voicu_babiciu', 'home', { friendly_name: 'Voicu Babiciu' }),
      st('person.ana_pop', 'home', { friendly_name: 'Ana Pop' }),
      st('hae.voicu_step_count', '5', { unit_of_measurement: 'count' }),
      st('hae.voicu_heart_rate_avg', '70', { unit_of_measurement: 'count/min' }),
      st('hae.voicu_weight_body_mass', '70', { unit_of_measurement: 'kg' }),
      st('sensor.health_auto_export_sleep_total', '7.5', { unit_of_measurement: 'h' }),
      st('sensor.health_auto_export_sleep_core', '3.5', { unit_of_measurement: 'h' }),
    );
    const d = discoverHealth(s);
    const v = byPerson(d, 'person.voicu_babiciu').metrics;
    expect(v.steps?.entity).toBe('hae.voicu_step_count');
    expect(v.heart_rate?.entity).toBe('hae.voicu_heart_rate_avg');
    expect(v.weight?.entity).toBe('hae.voicu_weight_body_mass');
    expect(byPerson(d, 'person.ana_pop').metrics).toEqual({});
    // one integration for the whole house cannot say whose it is: offered, with hours read as minutes
    expect(d.unassigned.map((m) => m.entity).sort()).toEqual([
      'sensor.health_auto_export_sleep_core',
      'sensor.health_auto_export_sleep_total',
    ]);
  });
});

describe('overrides', () => {
  const s = ownerHouse();
  test('an entity id wins over discovery and is marked manual', () => {
    const d = discoverHealth(s, undefined, undefined, {
      'person.szilvia_deak': {
        weight: 'sensor.withings_weight',
        steps: 'sensor.voicus_iphone_steps_2',
      },
    });
    expect(d.people[1].metrics.weight).toMatchObject({
      confidence: 'manual',
      scope: 'manual',
      available: true,
    });
    expect(entityOf(d, 'person.szilvia_deak', 'steps')).toBe('sensor.voicus_iphone_steps_2');
  });

  test('null switches a metric off and an unknown metric is ignored', () => {
    const d = discoverHealth(s, undefined, undefined, {
      'person.voicu_babiciu': { steps: null, nonsense: 'sensor.x' } as never,
    });
    expect(byPerson(d, 'person.voicu_babiciu').metrics.steps).toBeUndefined();
    expect(byPerson(d, 'person.voicu_babiciu').candidates.some((m) => m.metric === 'steps')).toBe(
      true,
    );
  });
});

describe('helpers', () => {
  test('people come from person entities, by name; trackers from attributes', () => {
    expect(peopleIn(ownerHouse()).map((p) => p.name)).toEqual([
      'Heimdall',
      'Szilvia Deak',
      'Voicu Babiciu',
    ]);
    expect(trackersOf(ownerHouse()['person.voicu_babiciu'])).toEqual([
      'device_tracker.voicus_iphone_2',
    ]);
    expect(trackersOf(undefined)).toEqual([]);
  });
});
