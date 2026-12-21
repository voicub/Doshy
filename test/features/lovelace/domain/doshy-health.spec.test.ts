import { expect, test } from 'vitest';
import { HEALTH_SPEC } from '@/features/lovelace/domain/doshy-health.spec';
import {
  flatten,
  setPath,
  stubConfig,
  validateConfig,
} from '@/features/lovelace/domain/lovelace-schema.utils';

const cfg = (extra: Record<string, unknown>) => ({ type: 'custom:doshy-health', ...extra });

test('a good config has no problems', () => {
  expect(
    validateConfig(
      HEALTH_SPEC,
      cfg({
        entity: 'person.a',
        entities: ['person.b', { entity: 'person.c' }],
        variant: 'trend',
        layout: 'stack',
        metrics: ['steps', 'heart_rate', 'hrv'],
        period: 'month',
        goals: [{ metric: 'steps', value: 9000 }],
        overrides: [{ person: 'person.b', metric: 'weight', entity: 'sensor.scale_weight' }, { metric: 'sleep', ignore: true }],
        units: 'imperial',
        hide_values: true,
        elements: { ring_steps: { color: '#ff5d8f', width: 10 }, numeral: { font_family: 'serif' } },
      }),
    ),
  ).toEqual([]);
});

test('a bad value is one plain sentence that names the key', () => {
  const variant = validateConfig(HEALTH_SPEC, cfg({ variant: 'pie' }));
  expect(variant).toHaveLength(1);
  expect(variant[0]).toContain('"variant"');
  expect(validateConfig(HEALTH_SPEC, cfg({ metrics: ['steps', 'not_a_metric'] }))[0]).toContain('"metrics"');
  expect(validateConfig(HEALTH_SPEC, cfg({ goals: [{ metric: 'steps' }] }))[0]).toContain('"goals" row 1');
  expect(validateConfig(HEALTH_SPEC, cfg({ overrides: [{ metric: 'weight', entity: 'bad id' }] }))[0]).toContain('"overrides" row 1');
});

test('an unknown element is refused with the list of known ones, the ring elements are known', () => {
  expect(validateConfig(HEALTH_SPEC, cfg({ elements: { nope: { color: 'red' } } })).join(' ')).toContain('Unknown element "nope"');
  const ids = HEALTH_SPEC.elements.map((e) => e.id);
  for (const id of ['ring_steps', 'ring_active_energy', 'ring_exercise', 'ring_floors', 'ring_distance', 'ring_track', 'core', 'numeral', 'label', 'tile', 'stages', 'reveal', 'footer'])
    expect(ids).toContain(id);
});

test('the footnote line is on by default and the metric choices are numbers only', () => {
  const footer = HEALTH_SPEC.fields.find((f) => f.key === 'show_footer');
  expect(footer?.default).toBe(true);
  const metrics = HEALTH_SPEC.fields.find((f) => f.key === 'metrics');
  const ids = (metrics?.choices ?? []).map((c) => c.value);
  expect(ids).toContain('steps');
  expect(ids).not.toContain('activity');
  expect(ids).not.toContain('battery');
  expect(ids).not.toContain('move_goal');
});

test('the stub config hides the values, so a picker preview shows no health value, and picks a person', () => {
  const hass = { states: { 'person.anna': { entity_id: 'person.anna', state: 'home', attributes: {} } } };
  expect(stubConfig(HEALTH_SPEC, hass)).toMatchObject({ type: 'custom:doshy-health', entity: 'person.anna', hide_values: true });
  expect(stubConfig(HEALTH_SPEC, undefined)).toMatchObject({ hide_values: true });
  expect(validateConfig(HEALTH_SPEC, stubConfig(HEALTH_SPEC, hass))).toEqual([]);
});

test('the editor round trip keeps goals, overrides and lists exactly', () => {
  const config = cfg({
    entity: 'person.a',
    goals: [{ metric: 'steps', value: 9000 }],
    overrides: [{ metric: 'weight', entity: 'sensor.scale_weight' }],
    metrics: ['steps', 'sleep'],
  });
  const flat = flatten(config, HEALTH_SPEC.fields);
  let back: Record<string, unknown> = { type: config.type };
  for (const [k, v] of Object.entries(flat)) back = setPath(back, k, v);
  expect(back).toEqual(config);
});
