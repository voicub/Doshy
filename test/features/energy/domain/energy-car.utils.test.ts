import { test } from 'vitest';
import assert from 'node:assert/strict';
import { carSoc, carSocEntity } from '@/features/energy/domain/energy-car.utils';
import type { EStates } from '@/features/energy/domain/energy.utils';

const sensor = (state: string, unit: string, extra: Record<string, string> = {}) => ({
  state,
  attributes: { unit_of_measurement: unit, ...extra },
});

test("a car's battery sensor is the percent battery sensor that shares its tracker's name", () => {
  const states: EStates = {
    'device_tracker.my_tesla_location': { state: 'home' },
    'sensor.my_tesla_battery_level': sensor('63', '%', { device_class: 'battery' }),
    'sensor.my_tesla_battery_range': sensor('250', 'km', { device_class: 'distance' }),
    'sensor.other_car_battery_level': sensor('11', '%', { device_class: 'battery' }),
  };
  assert.equal(
    carSocEntity('device_tracker.my_tesla_location', states),
    'sensor.my_tesla_battery_level',
  );
  assert.equal(carSocEntity('device_tracker.zoe', states), undefined);
  assert.equal(
    carSocEntity('device_tracker.me', states),
    undefined,
    'a very short name would match anything',
  );
});

test("the car's charge: the picked sensor first, then the tracker's attribute, then the matching sensor", () => {
  const states: EStates = {
    'device_tracker.my_ev': { state: 'home', attributes: { battery_level: 55 } },
    'sensor.picked': sensor('80', '%'),
    'sensor.my_ev_battery': sensor('40', '%', { device_class: 'battery' }),
  };
  assert.equal(
    carSoc({ currency: 'EUR', carSoc: 'sensor.picked' }, 'device_tracker.my_ev', states),
    80,
  );
  assert.equal(carSoc({ currency: 'EUR' }, 'device_tracker.my_ev', states), 55);
  assert.equal(
    carSoc({ currency: 'EUR', carSoc: 'sensor.gone' }, 'device_tracker.my_ev', {
      ...states,
      'device_tracker.my_ev': { state: 'home' },
    }),
    40,
  );
  assert.equal(carSoc({ currency: 'EUR' }, 'device_tracker.zzz', {}), undefined);
});
