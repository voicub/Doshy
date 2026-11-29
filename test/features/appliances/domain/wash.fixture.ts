import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { WashState } from '@/features/appliances/domain/washdata.utils';
import { washView } from '@/features/appliances/domain/wash-view.utils';

export const e = (
  entity_id: string,
  state: string,
  attributes: HAState['attributes'] = {},
  last_changed?: string,
): [string, HAState] => [entity_id, { entity_id, state, attributes, last_changed }];
export const toStates = (list: [string, HAState][]): Record<string, HAState> =>
  Object.fromEntries(list);

/** The owner's real washing machine (WashData 0.6.1), as GET /api/ha/states returned it: finished, plug entities beside it, no `options` yet. */
export const B = 'bathroom_washing_machine';
export const real = (over: Record<string, string> = {}): Record<string, HAState> => {
  const list: [string, HAState][] = [
    e(
      `sensor.${B}_state`,
      'finished',
      { friendly_name: 'Washing Machine State', device_class: 'enum' },
      '2026-11-22T17:16:13.403929+00:00',
    ),
    e(`sensor.${B}_program`, 'off', {
      friendly_name: 'Washing Machine Program',
      device_class: 'enum',
    }),
    e(`sensor.${B}_current_phase`, 'unknown', { friendly_name: 'Washing Machine Current Phase' }),
    e(`sensor.${B}_time_remaining`, 'unknown', {
      friendly_name: 'Washing Machine Time Remaining',
      unit_of_measurement: 'min',
      device_class: 'duration',
    }),
    e(`sensor.${B}_total_duration`, 'unknown', {
      friendly_name: 'Washing Machine Total Duration',
      unit_of_measurement: 'min',
    }),
    e(`sensor.${B}_progress`, '100', {
      friendly_name: 'Washing Machine Progress',
      unit_of_measurement: '%',
    }),
    e(`sensor.${B}_current_power`, '0.0', {
      friendly_name: 'Washing Machine Current Power',
      unit_of_measurement: 'W',
      device_class: 'power',
    }),
    e(`sensor.${B}_elapsed_time`, '0.0', {
      friendly_name: 'Washing Machine Elapsed Time',
      unit_of_measurement: 'min',
    }),
    e(`sensor.${B}_suggested_settings_available`, '3', {
      friendly_name: 'Washing Machine Suggested Settings Available',
    }),
    e(`sensor.${B}_cycle_count`, '1', {
      friendly_name: 'Washing Machine Cycle Count',
      unit_of_measurement: 'cycles',
    }),
    e(`sensor.${B}_energy_total`, '0.046', {
      friendly_name: 'Washing Machine Energy Total',
      unit_of_measurement: 'kWh',
    }),
    e(`sensor.${B}_last_cycle_duration`, 'unknown', { unit_of_measurement: 'min' }),
    e(`sensor.${B}_last_cycle_energy`, 'unknown', { unit_of_measurement: 'kWh' }),
    e(`sensor.${B}_last_cycle_cost`, 'unknown', { unit_of_measurement: 'RON' }),
    e(`sensor.${B}_last_cycle_start`, 'unknown', {}),
    e(`binary_sensor.${B}_running`, 'off', { friendly_name: 'Washing Machine Running' }),
    e(`binary_sensor.${B}_maintenance_due`, 'off', {
      friendly_name: 'Washing Machine Maintenance due',
    }),
    e(`select.${B}_cycle_program`, 'auto_detect', {
      friendly_name: 'Washing Machine Cycle Program',
    }),
    e(`button.${B}_force_end_cycle`, 'unknown', {}),
    e(`button.${B}_pause_cycle`, 'unavailable', {}),
    e(`button.${B}_resume_cycle`, 'unavailable', {}),
    e(`button.${B}_record_cycle_start`, 'unavailable', {}),
    e(`button.${B}_record_cycle_stop`, 'unavailable', {}),
    e(`button.${B}_mark_unloaded`, 'unavailable', {}),
    // the plug under it: not part of the family
    e(`switch.${B}_switch`, 'on', { friendly_name: 'Bathroom washing machine switch' }),
    e(`sensor.${B}_switch_power`, '0', { unit_of_measurement: 'W', device_class: 'power' }),
    e(`sensor.${B}_switch_energy`, '3.19', { unit_of_measurement: 'kWh' }),
    e(`select.${B}_switch_indicator_mode`, 'off/on', {}),
    e('update.washdata', 'off', { friendly_name: 'WashData' }),
  ];
  const s = toStates(list);
  for (const [id, state] of Object.entries(over))
    s[id] = { ...(s[id] ?? { entity_id: id, attributes: {} }), entity_id: id, state };
  return s;
};
/** `real()` with a state and a few readings set, like the other moments of a cycle. */
export const at = (state: WashState, over: Record<string, string> = {}) =>
  washView(real({ [`sensor.${B}_state`]: state, ...over }), B, NOW);
export const NOW = Date.parse('2026-11-22T20:00:00');
