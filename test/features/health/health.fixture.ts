// SYNTHETIC health fixtures: entity ids shaped like the owner's Home Assistant (Companion app on two iPhones, `_2` suffixes, an unavailable second phone) and the vendor integrations people use.
// Every number here is made up; no real health value is ever in a test.
import type { HAState } from '@/features/devices/domain/ha-state.model';

export const NOW = Date.parse('2026-12-21T12:00:00Z');

export type Extra = Partial<HAState['attributes']> & { at?: string };

export const st = (entity_id: string, state: string, a: Extra = {}): HAState => {
  const { at, ...attributes } = a;
  return {
    entity_id,
    state,
    attributes,
    last_changed: at ?? new Date(NOW - 4 * 60_000).toISOString(),
  };
};

export const states = (...l: HAState[]): Record<string, HAState> =>
  Object.fromEntries(l.map((s) => [s.entity_id, s]));

/** The owner's house: two named persons and a pet, one phone each. Voicu's entities carry `_2`; Szilvia's pedometer is unavailable. */
export function ownerHouse(): Record<string, HAState> {
  return states(
    st('person.voicu_babiciu', 'home', {
      friendly_name: 'Voicu Babiciu',
      device_trackers: ['device_tracker.voicus_iphone_2'],
      source: 'device_tracker.voicus_iphone_2',
    }),
    st('person.szilvia_deak', 'home', {
      friendly_name: 'Szilvia Deak',
      device_trackers: ['device_tracker.szilvia_szabinas_iphone'],
    }),
    st('person.heimdall', 'home', { friendly_name: 'Heimdall' }),
    st('device_tracker.voicus_iphone_2', 'home'),
    st('device_tracker.szilvia_szabinas_iphone', 'home'),
    st('sensor.voicus_iphone_steps_2', '4200', { unit_of_measurement: 'steps' }),
    st('sensor.voicus_iphone_distance_2', '3100', { unit_of_measurement: 'm' }),
    st('sensor.voicus_iphone_floors_ascended_2', '6', { unit_of_measurement: 'floors' }),
    st('sensor.voicus_iphone_floors_descended_2', '5', { unit_of_measurement: 'floors' }),
    st('sensor.voicus_iphone_activity_2', 'Walking'),
    st('sensor.voicus_iphone_current_cadence', '1.8', { unit_of_measurement: 'steps/s' }),
    st('sensor.voicus_iphone_average_active_pace', '1.3', { unit_of_measurement: 'm/s' }),
    st('sensor.voicus_iphone_battery_level_2', '71', {
      unit_of_measurement: '%',
      device_class: 'battery',
    }),
    st('sensor.szilvia_szabinas_iphone_steps', 'unavailable', { unit_of_measurement: 'steps' }),
    st('sensor.szilvia_szabinas_iphone_distance', 'unavailable', { unit_of_measurement: 'm' }),
    st('sensor.szilvia_szabinas_iphone_battery_level', '40', { unit_of_measurement: '%' }),
    // vendor style, no person in the name
    st('sensor.withings_weight', '70', { unit_of_measurement: 'kg', device_class: 'weight' }),
    st('sensor.oura_sleep_score', '80'),
    st('sensor.garmin_resting_heart_rate', '55', { unit_of_measurement: 'bpm' }),
  );
}

/** Apple Health sensors of one iPhone, as the Companion app docs name them (prefix `voicus_iphone`). */
export function appleHealth(prefix = 'voicus_iphone', suffix = ''): Record<string, HAState> {
  const e = (name: string, state: string, unit?: string) =>
    st(`sensor.${prefix}_${name}${suffix}`, state, unit ? { unit_of_measurement: unit } : {});
  return states(
    e('health_steps', '5000', 'steps'),
    e('walking_running_distance', '3.5', 'km'),
    e('active_energy', '250', 'kcal'),
    e('flights_climbed', '4', 'floors'),
    e('exercise_time', '20', 'min'),
    e('heart_rate', '70', 'bpm'),
    e('resting_heart_rate', '56', 'bpm'),
    e('heart_rate_variability', '48', 'ms'),
    e('sleep_duration', '430', 'min'),
    e('deep_sleep', '70', 'min'),
    e('rem_sleep', '90', 'min'),
    e('core_sleep', '240', 'min'),
    e('awake', '30', 'min'),
    e('weight', '72.5', 'kg'),
    e('blood_oxygen', '97', '%'),
    e('move_goal', '600', 'kcal'),
    e('exercise_goal', '45', 'min'),
  );
}
