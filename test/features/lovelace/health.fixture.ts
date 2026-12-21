import type { HealthStates } from '@/features/lovelace/domain/health.adapter';

// SYNTHETIC fixtures only (made-up people and numbers), shaped like the entity ids of the Companion app on two iPhones: the Apple Health sensors of one phone, the motion and
// pedometer sensors of another (Home Assistant's _2 suffix), a phone whose sensors are unavailable, and vendor style sensors nobody owns. Shared by the health card tests.

export const NOW = Date.parse('2026-06-10T14:00:00Z');
export const AGO = new Date(NOW - 60_000).toISOString();
export const st = (id: string, state: string, attributes: Record<string, unknown> = {}) =>
  [id, { entity_id: id, state, attributes, last_updated: AGO, last_changed: AGO }] as const;

export const states = Object.fromEntries([
  st('person.ioana', 'home', { friendly_name: 'Ioana', source: 'device_tracker.ioanas_iphone' }),
  st('person.radu', 'home', { friendly_name: 'Radu', source: 'device_tracker.radus_iphone_2' }),
  st('person.mara', 'home', { friendly_name: 'Mara', source: 'device_tracker.maras_iphone' }),
  st('person.tom', 'home', { friendly_name: 'Tom' }),
  st('device_tracker.ioanas_iphone', 'home'),
  st('device_tracker.radus_iphone_2', 'home'),
  st('device_tracker.maras_iphone', 'home'),
  st('sensor.ioanas_iphone_health_steps', '7412', { unit_of_measurement: 'steps' }),
  st('sensor.ioanas_iphone_walking_running_distance', '5.61', { unit_of_measurement: 'km' }),
  st('sensor.ioanas_iphone_heart_rate', '72', { unit_of_measurement: 'bpm' }),
  st('sensor.ioanas_iphone_sleep_duration', '441', { unit_of_measurement: 'min' }),
  st('sensor.ioanas_iphone_deep_sleep', '74', { unit_of_measurement: 'min' }),
  st('sensor.ioanas_iphone_core_sleep', '262', { unit_of_measurement: 'min' }),
  st('sensor.ioanas_iphone_rem_sleep', '88', { unit_of_measurement: 'min' }),
  st('sensor.ioanas_iphone_activity', 'Walking'),
  st('sensor.ioanas_iphone_battery_level', '64', {
    unit_of_measurement: '%',
    device_class: 'battery',
  }),
  st('sensor.radus_iphone_steps_2', '4210', { unit_of_measurement: 'steps' }),
  st('sensor.radus_iphone_distance_2', '3120', { unit_of_measurement: 'm' }),
  st('sensor.radus_iphone_floors_ascended_2', '4', { unit_of_measurement: 'floors' }),
  st('sensor.radus_iphone_activity_2', 'Stationary'),
  st('sensor.radus_iphone_current_cadence', '0', { unit_of_measurement: 'steps/s' }),
  st('sensor.radus_iphone_average_active_pace', '1.3', { unit_of_measurement: 'm/s' }),
  st('sensor.maras_iphone_health_steps', 'unavailable', { unit_of_measurement: 'steps' }),
  st('sensor.maras_iphone_heart_rate', 'unavailable', { unit_of_measurement: 'bpm' }),
  st('sensor.withings_weight', '78.4', { unit_of_measurement: 'kg', device_class: 'weight' }),
  st('sensor.garmin_resting_heart_rate', '54', { unit_of_measurement: 'bpm' }),
]) as unknown as HealthStates;
