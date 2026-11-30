import { expect, test } from 'vitest';
import { ENERGY_BARS_SPEC } from '@/features/lovelace/domain/doshy-energy-bars.spec';
import { ENERGY_SANKEY_SPEC } from '@/features/lovelace/domain/doshy-energy-sankey.spec';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

test('both cards need nothing but their type', () => {
  expect(validateConfig(ENERGY_BARS_SPEC, { type: 'custom:doshy-energy-bars' })).toEqual([]);
  expect(validateConfig(ENERGY_SANKEY_SPEC, { type: 'custom:doshy-energy-sankey' })).toEqual([]);
  expect(stubConfig(ENERGY_BARS_SPEC, { states: {} })).toEqual({
    type: 'custom:doshy-energy-bars',
  });
  expect(stubConfig(ENERGY_SANKEY_SPEC, { states: {} })).toEqual({
    type: 'custom:doshy-energy-sankey',
  });
});

test('a full bars config is accepted, devices as ids or as rows with names', () => {
  const config = {
    type: 'custom:doshy-energy-bars',
    period: 'month',
    periods: ['day', 'month'],
    mode: 'grouped',
    unit: 'kWh',
    source: 'manual',
    solar_entities: ['sensor.solar'],
    grid_import_entities: ['sensor.import'],
    device_entities: ['sensor.a', { entity: 'sensor.b', name: 'B' }],
    price: 0.3,
    export_price_entity: 'sensor.sell',
    co2_factor: 200,
    elements: {
      bar_solar: { color: '#fc0', gradient: true },
      ring_self_sufficiency: { width: 10 },
      tooltip: { background: '#000' },
    },
  };
  expect(validateConfig(ENERGY_BARS_SPEC, config)).toEqual([]);
});

test('wrong values give one sentence that says what to fix', () => {
  const bad = validateConfig(ENERGY_BARS_SPEC, {
    type: 'custom:doshy-energy-bars',
    period: 'decade',
    mode: 'pie',
    price: 'cheap',
    solar_entities: ['not an entity'],
  });
  expect(bad.some((m) => m.includes('"period"') && m.includes('day, week, month, year'))).toBe(
    true,
  );
  expect(bad.some((m) => m.includes('"mode"'))).toBe(true);
  expect(bad.some((m) => m.includes('"price"'))).toBe(true);
  expect(bad.some((m) => m.includes('"solar_entities"'))).toBe(true);
});

test('unknown elements are named with the ones that exist', () => {
  const bad = validateConfig(ENERGY_SANKEY_SPEC, {
    type: 'custom:doshy-energy-sankey',
    elements: { node_moon: { color: 'red' } },
  });
  expect(bad[0]).toContain('node_moon');
  expect(bad[0]).toContain('node_solar');
  expect(
    validateConfig(ENERGY_SANKEY_SPEC, {
      type: 'custom:doshy-energy-sankey',
      mode: 'live',
      live_devices: ['sensor.a', { entity: 'sensor.b' }],
      elements: { band_solar: { color: 'gold' }, node_battery_in: { visible: false } },
    }),
  ).toEqual([]);
});

test('the elements of the issue brief all exist on the bars card', () => {
  const ids = ENERGY_BARS_SPEC.elements.map((e) => e.id);
  for (const id of [
    'bar_consumption',
    'bar_solar',
    'bar_import',
    'bar_export',
    'bar_battery',
    'axis_x',
    'axis_y',
    'grid',
    'ring_self_sufficiency',
    'ring_self_consumption',
    'total',
    'cost',
    'co2',
    'delta',
    'period',
    'tooltip',
    'legend',
    'title',
  ])
    expect(ids, id).toContain(id);
  const sk = ENERGY_SANKEY_SPEC.elements.map((e) => e.id);
  for (const id of ['node', 'band', 'label', 'value', 'title', 'tooltip', 'legend'])
    expect(sk, id).toContain(id);
});
