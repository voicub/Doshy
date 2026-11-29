import { test } from 'vitest';
import assert from 'node:assert/strict';
import { fillSources, parseEnergyPrefs } from '@/features/energy/domain/energy-prefs.utils';
import type { States } from '@/features/energy/domain/flows.utils';

test('the Energy dashboard setup is read defensively', () => {
  const g = parseEnergyPrefs({
    energy_sources: [
      { type: 'solar', stat_energy_from: 'sensor.pv_total' },
      { type: 'solar', stat_energy_from: 'sensor.second_pv' },
      {
        type: 'grid',
        flow_from: [
          {
            stat_energy_from: 'sensor.grid_in',
            entity_energy_price: null,
            number_energy_price: 0.27,
          },
        ],
        flow_to: [{ stat_energy_to: 'sensor.grid_out' }],
        power: [{ stat_rate: 'sensor.grid_w' }],
      },
      {
        type: 'battery',
        stat_energy_from: 'sensor.b_out',
        stat_energy_to: 'sensor.b_in',
        power_config: { stat_rate_inverted: 'sensor.b_w' },
      },
      { type: 'gas', stat_energy_from: 'sensor.gas' },
    ],
  });
  assert.deepEqual(g, {
    solarKwh: 'sensor.pv_total',
    importKwh: 'sensor.grid_in',
    fixedPrice: 0.27,
    exportKwh: 'sensor.grid_out',
    grid: 'sensor.grid_w',
    battery: 'sensor.b_w',
    batteryInvert: true,
  });
  assert.deepEqual(
    parseEnergyPrefs({
      energy_sources: [
        {
          type: 'grid',
          flow_from: [{ entity_energy_price: 'sensor.price', number_energy_price: 0.5 }],
        },
      ],
    }),
    { price: 'sensor.price' },
  );
  for (const junk of [
    null,
    5,
    'x',
    [],
    {},
    { energy_sources: 'no' },
    { energy_sources: [null, 3, { type: 'grid', flow_from: 'x' }] },
  ])
    assert.deepEqual(parseEnergyPrefs(junk), {});
  assert.deepEqual(
    parseEnergyPrefs({ energy_sources: [{ type: 'solar', stat_energy_from: 'not valid' }] }),
    {},
  );
});

const live = (id: string, state: string, unit: string, extra: Record<string, string> = {}) =>
  [id, { entity_id: id, state, attributes: { unit_of_measurement: unit, ...extra } }] as const;
const states = Object.fromEntries([
  live('sensor.solar_power', '1200', 'W'),
  live('sensor.grid_power', '300', 'W'),
  live('sensor.home_battery_power', '-100', 'W'),
  live('sensor.wallbox_power', '0', 'W'),
  live('sensor.home_battery_soc', '55', '%'),
  live('sensor.tariff_price', '0.3', 'EUR/kWh'),
  live('sensor.pv_total', '1000', 'kWh'),
]) as States;

test("filling the gaps prefers Home Assistant's setup, then names, and never overwrites the user", () => {
  const r = fillSources(
    { currency: 'EUR', solar: 'sensor.mine' },
    { grid: 'sensor.grid_power', solarKwh: 'sensor.pv_total', fixedPrice: 0.2 },
    { ...states, 'sensor.mine': states['sensor.solar_power'] },
  );
  assert.equal(r.next.solar, 'sensor.mine', 'kept');
  assert.equal(r.next.grid, 'sensor.grid_power');
  assert.equal(r.next.solarKwh, 'sensor.pv_total');
  assert.equal(r.next.battery, 'sensor.home_battery_power');
  assert.equal(r.next.ev, 'sensor.wallbox_power');
  assert.equal(r.next.batterySoc, 'sensor.home_battery_soc');
  assert.equal(
    r.next.price,
    undefined,
    "Home Assistant's fixed price is used instead of a price sensor guess",
  );
  assert.equal(r.next.fixedPrice, 0.2);
  assert.equal(r.fromHa, 3, 'grid, kWh counter, fixed price');
  assert.ok(r.byName >= 3);
});

test('a price sensor is found by name when no price is set', () => {
  assert.equal(fillSources({ currency: 'EUR' }, null, states).next.price, 'sensor.tariff_price');
});

test('filling the gaps skips sensors that do not exist and uses no sensor twice', () => {
  const r = fillSources({ currency: 'EUR' }, { grid: 'sensor.vanished' }, states);
  assert.notEqual(r.next.grid, 'sensor.vanished');
  const used = Object.values(r.next).filter(
    (v) => typeof v === 'string' && v.startsWith('sensor.'),
  );
  assert.equal(new Set(used).size, used.length);
  const none = fillSources({ currency: 'EUR' }, null, {});
  assert.deepEqual(none.next, { currency: 'EUR' });
});

test('a fixed price the user set blocks a price sensor guess', () => {
  assert.equal(
    fillSources({ currency: 'EUR', fixedPrice: 0.5 }, null, states).next.price,
    undefined,
  );
});
