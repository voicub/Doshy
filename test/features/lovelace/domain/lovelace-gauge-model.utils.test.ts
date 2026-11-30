import { expect, test } from 'vitest';
import { GAUGE_SPEC } from '@/features/lovelace/domain/doshy-gauge.spec';
import { CardContext } from '@/features/lovelace/domain/lovelace-context.utils';
import {
  buildGaugeModel,
  parseRings,
  type GaugeConfig,
} from '@/features/lovelace/domain/lovelace-gauge-model.utils';

const states = {
  'sensor.bat': { entity_id: 'sensor.bat', state: '64', attributes: { unit_of_measurement: '%' } },
  'sensor.off': { entity_id: 'sensor.off', state: 'unavailable', attributes: {} },
  'sensor.word': { entity_id: 'sensor.word', state: 'high', attributes: {} },
};
const model = (config: Record<string, unknown>, history?: { t: number; v: number }[]) => {
  const cfg = { type: 'custom:doshy-gauge', entity: 'sensor.bat', ...config };
  const ctx = new CardContext(cfg, states, GAUGE_SPEC, {
    stateIcon: false,
    jinja: new Map(),
    wanted: new Map(),
  });
  return buildGaugeModel(ctx, cfg as GaugeConfig, { animated: false, uid: 'g1', history });
};

test('a plain gauge reads the value, the unit and a 0..100 range', () => {
  const m = model({});
  expect(m).toMatchObject({
    style: 'radial',
    value: 64,
    unit: '%',
    min: 0,
    max: 100,
    fraction: 0.64,
    mode: 'solid',
    needle: false,
    showTicks: false,
    rounded: true,
  });
});

test('the speedometer has a needle and ticks by default and both can be switched off', () => {
  expect(model({ style: 'speedometer' })).toMatchObject({ needle: true, showTicks: true });
  expect(model({ style: 'speedometer', needle: false, show_ticks: false })).toMatchObject({
    needle: false,
    showTicks: false,
  });
});

test('an unknown style falls back to radial', () => {
  expect(model({ style: 'bogus' }).style).toBe('radial');
});

test('zone mode takes the colour of the zone the value is in', () => {
  const m = model({
    color_mode: 'zone',
    zones: [
      { to: 50, color: '#ff0000' },
      { to: 100, color: '#00ff00' },
    ],
  });
  expect(m.color).toBe('#00ff00');
  expect(m.zones).toHaveLength(2);
});

test('a zone mode without zones uses the green to red preset; solid without zones has none', () => {
  expect(model({ color_mode: 'segments' }).zones).toHaveLength(3);
  expect(model({}).zones).toEqual([]);
  expect(model({ zone_preset: 'red-green' }).zones).toHaveLength(3);
});

test('zones with unsafe colours are dropped (the preset takes over) and never reach the markup', () => {
  const m = model({ color_mode: 'zone', zones: [{ to: 100, color: 'red; background: url(x)' }] });
  expect(m.zones.every((z) => !/url|;/.test(z.color))).toBe(true);
  expect(m.zones).toHaveLength(3);
  expect(model({ zones: [{ to: 100, color: 'url(x)' }] }).mode).toBe('solid');
});

test('gradient mode colours by the position on the gradient', () => {
  const m = model({
    color_mode: 'gradient',
    zones: [
      { to: 50, color: '#000000' },
      { to: 100, color: '#ffffff' },
    ],
  });
  expect(m.stops.length).toBeGreaterThan(2);
  expect(m.color.startsWith('rgb(') || m.color.startsWith('#')).toBe(true);
});

test('target, markers and the extremes of the history become marks', () => {
  const m = model(
    {
      target: 80,
      markers: [{ value: 20, label: 'Low', color: '#fff' }, { value: 'x' }],
      extremes: 'day',
    },
    [
      { t: 1, v: 10 },
      { t: 2, v: 90 },
    ],
  );
  expect(m.marks.map((k) => [k.kind, k.value])).toEqual([
    ['target', 80],
    ['marker', 20],
    ['extreme', 10],
    ['extreme', 90],
  ]);
});

test('extremes are converted like the live value', () => {
  const m = model({ extremes: 'week', scale: 2 }, [
    { t: 1, v: 10 },
    { t: 2, v: 20 },
  ]);
  expect(m.marks.filter((k) => k.kind === 'extreme').map((k) => k.value)).toEqual([20, 40]);
});

test('an unavailable entity gives no value and is gone', () => {
  expect(model({ entity: 'sensor.off' })).toMatchObject({ value: null, gone: true, fraction: 0 });
  expect(model({ entity: 'sensor.missing' }).gone).toBe(true);
});

test('text states map to positions and keep their label', () => {
  const m = model({
    entity: 'sensor.word',
    value_map: [{ state: 'high', value: 90, label: 'High' }],
  });
  expect(m).toMatchObject({ value: 90, text: 'High', fraction: 0.9 });
});

test('min equal to max falls back to 0..100 and out of range values clamp', () => {
  expect(model({ min: 5, max: 5 })).toMatchObject({ min: 0, max: 100 });
  expect(model({ min: 0, max: 10 }).fraction).toBe(1);
});

test('parseRings keeps up to four rows with entities and accepts plain ids', () => {
  const r = parseRings([
    'sensor.a',
    { entity: 'sensor.b', color: 'red', min: 0, max: 5 },
    { name: 'no entity' },
    'sensor.c',
    'sensor.d',
    'sensor.e',
  ]);
  expect(r.map((x) => x.entity)).toEqual(['sensor.a', 'sensor.b', 'sensor.c', 'sensor.d']);
  expect(r[1].color).toContain('red');
  expect(r[1]).toMatchObject({ min: 0, max: 5 });
  expect(parseRings(undefined)).toEqual([]);
});
