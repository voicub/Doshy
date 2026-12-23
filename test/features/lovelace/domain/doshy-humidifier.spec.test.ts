import { expect, test } from 'vitest';
import { HUMIDIFIER_SPEC } from '@/features/lovelace/domain/doshy-humidifier.spec';
import { COMPANION_KEYS } from '@/features/lovelace/domain/lovelace-humidifier.utils';
import {
  flatten,
  formSchema,
  setPath,
  stubConfig,
  validateConfig,
} from '@/features/lovelace/domain/lovelace-schema.utils';

const cfg = (extra: Record<string, unknown>) => ({ type: 'custom:doshy-humidifier', ...extra });

test('a full config of the owner dehumidifier has no problems', () => {
  expect(
    validateConfig(
      HUMIDIFIER_SPEC,
      cfg({
        entity: 'humidifier.office_dehumidifier',
        variant: 'ring',
        step: 5,
        min: 35,
        max: 70,
        comfort: [40, 60],
        power: 'sensor.office_dehumidifier_power',
        energy: 'sensor.office_dehumidifier_energy',
        temperature: 'sensor.office_dehumidifier_device_temperature',
        connected: 'binary_sensor.office_dehumidifier_consumer_connected',
        tank_full: 'binary_sensor.office_dehumidifier_tank',
        fan: 'switch.office_dehumidifier_fan',
        plug: 'switch.office_dehumidifier',
        humidity_sensor: 'sensor.office_humidity',
        show_modes: false,
        elements: { handle: { color: '#fff' }, band: { width: 4 }, chip: { color: 'red' } },
        rules: [
          { attribute: 'action', value: 'drying', element: 'status', style: { color: 'teal' } },
        ],
      }),
    ),
  ).toEqual([]);
});

test('bad values are plain sentences that name the key', () => {
  const bad = (extra: Record<string, unknown>) =>
    validateConfig(HUMIDIFIER_SPEC, cfg({ entity: 'humidifier.a', ...extra })).join(' ');
  expect(bad({ variant: 'donut' })).toContain(
    '"variant" must be one of: ring, compact, stat, tiles',
  );
  expect(bad({ step: 'big' })).toContain('"step" must be a number');
  expect(bad({ power: 'not an entity' })).toContain('"power" must be an entity id');
  expect(bad({ show_power: 'yes' })).toContain('"show_power"');
  expect(bad({ elements: { dail: {} } })).toContain('Unknown element "dail"');
  expect(validateConfig(HUMIDIFIER_SPEC, cfg({}))).toEqual([
    '"entity" is required (Humidifier or dehumidifier).',
  ]);
});

test('every companion key of the model is an option with its own entity domains', () => {
  for (const key of COMPANION_KEYS) {
    const f = HUMIDIFIER_SPEC.fields.find((x) => x.key === key);
    expect(f?.kind, key).toBe('entity');
    expect(f?.domains?.length, key).toBeGreaterThan(0);
  }
  expect(HUMIDIFIER_SPEC.fields.find((f) => f.key === 'entity')?.domains).toEqual([
    'humidifier',
    'switch',
  ]);
});

test('the elements the card draws are all declared, and the chips and tiles open the details by default', () => {
  const ids = HUMIDIFIER_SPEC.elements.map((e) => e.id);
  for (const id of [
    'dial',
    'band',
    'progress',
    'handle',
    'marker',
    'aura',
    'target',
    'current',
    'status',
    'comfort',
    'step',
    'power',
    'mode',
    'chip',
    'tile',
    'bar',
    'line',
    'area',
    'title',
    'card',
  ])
    expect(ids, id).toContain(id);
  for (const id of ['chip', 'tile'])
    expect(HUMIDIFIER_SPEC.elements.find((e) => e.id === id)?.tap).toEqual({ action: 'more-info' });
  // a hold on the ring must never open the details by itself: it would fire while a finger rests on the handle
  expect(HUMIDIFIER_SPEC.elements.find((e) => e.id === 'card')?.hold).toBeUndefined();
});

test('the stub picks a humidifier of the home, alive first', () => {
  const hass = {
    states: {
      'humidifier.a': { entity_id: 'humidifier.a', state: 'unavailable', attributes: {} },
      'humidifier.b': { entity_id: 'humidifier.b', state: 'on', attributes: {} },
    },
  };
  expect(stubConfig(HUMIDIFIER_SPEC, hass)).toMatchObject({
    type: 'custom:doshy-humidifier',
    entity: 'humidifier.b',
  });
  expect(validateConfig(HUMIDIFIER_SPEC, stubConfig(HUMIDIFIER_SPEC, hass))).toEqual([]);
});

test('the editor offers an entity picker for humidifiers and plain selects, and round trips the config', () => {
  const form = formSchema(HUMIDIFIER_SPEC.fields);
  const find = (name: string) => form.find((x) => 'name' in x && x.name === name);
  expect(find('entity')).toMatchObject({
    selector: { entity: { domain: ['humidifier', 'switch'] } },
  });
  expect(find('variant')).toMatchObject({ selector: { select: { mode: 'dropdown' } } });
  expect(find('tank_full')).toMatchObject({ selector: { entity: { domain: ['binary_sensor'] } } });
  const config = cfg({
    entity: 'humidifier.a',
    variant: 'stat',
    step: 2,
    comfort: [45, 55],
    power: 'sensor.p',
    show_chips: false,
    look: { preset: 'aurora' },
  });
  let back: Record<string, unknown> = { type: config.type };
  for (const [k, v] of Object.entries(flatten(config, HUMIDIFIER_SPEC.fields)))
    back = setPath(back, k, v);
  expect(back).toEqual(config);
});
