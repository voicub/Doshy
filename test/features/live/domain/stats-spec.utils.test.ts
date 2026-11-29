import { describe, expect, it } from 'vitest';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeRoom,
} from '@test/features/plans/domain/plan.fixture';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { buildSpec } from '@/features/live/domain/stats-spec.utils';

const statesOf = (...list: HAState[]) => Object.fromEntries(list.map((s) => [s.entity_id, s]));
const sensor = (id: string, friendly_name?: string) =>
  makeHaState(id, '1', friendly_name ? { friendly_name } : {});

describe('buildSpec', () => {
  it('is empty for an empty plan and no states', () => {
    expect(buildSpec(makePlan(), {})).toEqual({
      temps: [],
      hums: [],
      thermostat: undefined,
      power: undefined,
      energy: undefined,
      consumers: [],
      lights: [],
      openings: [],
    });
  });

  it('takes the well-known climate sensors that exist, outdoor flagged, in a fixed order', () => {
    const states = statesOf(
      sensor('sensor.outside_temperature'),
      sensor('sensor.bedroom_climate_temperature'),
      sensor('sensor.office_climate_humidity'),
    );
    const spec = buildSpec(makePlan(), states);
    expect(spec.temps).toEqual([
      { id: 'sensor.bedroom_climate_temperature', label: 'Bedroom', outdoor: undefined },
      { id: 'sensor.outside_temperature', label: 'Outside', outdoor: true },
    ]);
    expect(spec.hums).toEqual([
      { id: 'sensor.office_climate_humidity', label: 'Office', outdoor: undefined },
    ]);
  });

  it('adds the temperature sensors of the rooms, with the matching humidity sensor', () => {
    const states = statesOf(
      sensor('sensor.kitchen_temperature'),
      sensor('sensor.kitchen_humidity'),
      sensor('sensor.hall_temperature'),
      sensor('sensor.office_climate_temperature'),
    );
    const plan = makePlan({
      rooms: [
        makeRoom({ id: 'k', name: 'Kitchen', tempEntity: 'sensor.kitchen_temperature' }),
        makeRoom({ id: 'h', name: 'Hall', tempEntity: 'sensor.hall_temperature' }),
        makeRoom({ id: 'o', name: 'Study', tempEntity: 'sensor.office_climate_temperature' }),
        makeRoom({ id: 'g', name: 'Ghost', tempEntity: 'sensor.ghost_temperature' }),
        makeRoom({ id: 'n', name: 'Bare' }),
      ],
    });
    const spec = buildSpec(plan, states);
    expect(spec.temps.map((t) => [t.id, t.label])).toEqual([
      ['sensor.office_climate_temperature', 'Office'], // already well known: not listed twice
      ['sensor.kitchen_temperature', 'Kitchen'],
      ['sensor.hall_temperature', 'Hall'],
    ]);
    expect(spec.hums).toEqual([{ id: 'sensor.kitchen_humidity', label: 'Kitchen' }]);
  });

  it('picks the thermostat of the plan, else the default one, else none', () => {
    const climate = (id: string) => makeHaState(id, 'heat');
    const plan = makePlan({
      items: [
        makeItem({ id: 'a', entity: 'climate.missing' }),
        makeItem({ id: 'b', entity: 'climate.bedroom' }),
      ],
    });
    expect(buildSpec(plan, statesOf(climate('climate.bedroom'))).thermostat).toBe(
      'climate.bedroom',
    );
    expect(buildSpec(makePlan(), statesOf(climate('climate.flat_thermostat'))).thermostat).toBe(
      'climate.flat_thermostat',
    );
    expect(buildSpec(plan, {}).thermostat).toBeUndefined();
  });

  it('takes the house power and energy meters when they exist', () => {
    const spec = buildSpec(
      makePlan(),
      statesOf(sensor('sensor.house_power_power'), sensor('sensor.house_power_energy')),
    );
    expect(spec.power).toBe('sensor.house_power_power');
    expect(spec.energy).toBe('sensor.house_power_energy');
    expect(
      buildSpec(makePlan(), statesOf(sensor('sensor.house_power_power'))).energy,
    ).toBeUndefined();
  });

  it('lists consumers that have a power or an energy sensor, in the fixed order', () => {
    const spec = buildSpec(
      makePlan(),
      statesOf(
        sensor('sensor.house_thermostat_energy'),
        sensor('sensor.office_pc_display_power'),
        sensor('sensor.office_pc_display_energy'),
        sensor('sensor.office_dehumidifier_voltage'),
      ),
    );
    expect(spec.consumers).toEqual([
      {
        label: 'PC display',
        power: 'sensor.office_pc_display_power',
        energy: 'sensor.office_pc_display_energy',
      },
      { label: 'Thermostat', power: undefined, energy: 'sensor.house_thermostat_energy' },
    ]);
  });

  it('lists the lights linked to furniture in the rooms once each, named by the state', () => {
    const states = statesOf(
      makeHaState('light.lamp', 'on', { friendly_name: 'Reading lamp' }),
      makeHaState('light.bare', 'off'),
    );
    const plan = makePlan({
      rooms: [
        makeRoom({ id: 'r1', x: 0, y: 0, w: 4, h: 3 }),
        makeRoom({ id: 'r2', x: 0, y: 0, w: 5, h: 5 }),
      ],
      items: [
        makeItem({ id: 'a', x: 1, y: 1, entity: 'light.lamp' }),
        makeItem({ id: 'b', x: 2, y: 2, entity: 'light.bare' }),
        makeItem({ id: 'c', x: 1, y: 2, entity: 'light.unknown' }),
        makeItem({ id: 'd', x: 1, y: 2, entity: 'sensor.not_a_light' }),
      ],
    });
    expect(buildSpec(plan, states).lights).toEqual([
      { id: 'light.lamp', label: 'Reading lamp' },
      { id: 'light.bare', label: 'light.bare' },
    ]);
  });

  it('lists each opening entity once, without the word contact', () => {
    const states = statesOf(
      makeHaState('binary_sensor.door', 'off', { friendly_name: 'Front Door Contact' }),
      makeHaState('binary_sensor.win', 'off'),
    );
    const plan = makePlan({
      openings: [
        makeOpening({ id: 'o1', entity: 'binary_sensor.door' }),
        makeOpening({ id: 'o2', entity: 'binary_sensor.door' }),
        makeOpening({ id: 'o3', entity: 'binary_sensor.win', type: 'window' }),
        makeOpening({ id: 'o4', entity: 'binary_sensor.gone' }),
        makeOpening({ id: 'o5' }),
      ],
    });
    expect(buildSpec(plan, states).openings).toEqual([
      { id: 'binary_sensor.door', label: 'Front Door' },
      { id: 'binary_sensor.win', label: 'binary_sensor.win' },
    ]);
  });
});
