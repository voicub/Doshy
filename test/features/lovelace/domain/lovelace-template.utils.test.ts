import { expect, test } from 'vitest';
import { evalExpression, hasTemplate, needsJinja, renderTemplate } from '@/features/lovelace/domain/lovelace-template.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const light = ent('light.kitchen', 'on', { friendly_name: 'Kitchen', brightness: 128, brightness_pct: 50, unit_of_measurement: 'W' });
const sensor = ent('sensor.t', '20.456', { friendly_name: 'Temp', unit_of_measurement: '°C' });
const ctx = { entity: light, states: statesOf(light, sensor) };

test('plain text and detection', () => {
  expect(renderTemplate('hello', ctx)).toBe('hello');
  expect(hasTemplate('a {{ state }}')).toBe(true);
  expect(needsJinja('{% if x %}a{% endif %}')).toBe(true);
  expect(needsJinja('{{ state }}')).toBe(false);
});

test('names state, name, attr, entity_id, unit, domain', () => {
  expect(renderTemplate('{{ state }}|{{ name }}|{{ attr.brightness_pct }}|{{ entity_id }}|{{ unit }}|{{ domain }}', ctx)).toBe('on|Kitchen|50|light.kitchen|W|light');
  expect(renderTemplate("{{ attr['brightness'] }}", ctx)).toBe('128');
});

test('states(), state_attr(), is_state(), has_value()', () => {
  expect(renderTemplate("{{ states('sensor.t') }}", ctx)).toBe('20.456');
  expect(renderTemplate("{{ state_attr('light.kitchen', 'brightness') }}", ctx)).toBe('128');
  expect(renderTemplate("{{ is_state('light.kitchen', 'on') }}", ctx)).toBe('true');
  expect(renderTemplate("{{ has_value('sensor.missing') }}", ctx)).toBe('false');
});

test('filters', () => {
  expect(renderTemplate("{{ states('sensor.t') | float | round(1) }}", ctx)).toBe('20.5');
  expect(renderTemplate("{{ states('sensor.t') | round }}", ctx)).toBe('20');
  expect(renderTemplate('{{ name | upper }} {{ name | lower }} {{ "a b" | title }}', ctx)).toBe('KITCHEN kitchen A B');
  expect(renderTemplate("{{ states('sensor.nope') | default('n/a') }}", ctx)).toBe('n/a');
  expect(renderTemplate('{{ "abcdefghij" | truncate(5) }}', ctx)).toBe('abcd...');
  expect(renderTemplate('{{ -3 | abs }}', ctx)).toBe('3');
  expect(renderTemplate('{{ "a-b" | replace("-", "+") }}', ctx)).toBe('a+b');
});

test('arithmetic with the filter binding tighter, as Jinja does', () => {
  expect(renderTemplate('{{ 2 + 3 * 4 }}', ctx)).toBe('14');
  expect(renderTemplate('{{ (attr.brightness / 2.55) | round(0) }}', ctx)).toBe('50');
  expect(renderTemplate('{{ attr.brightness / 2.55 | round(0) }}', ctx)).toBe(String(Math.round((128 / 3) * 1e6) / 1e6));
  expect(renderTemplate('{{ 1 / 0 }}', ctx)).toBe('');
  expect(renderTemplate("{{ 'a' + 'b' }}", ctx)).toBe('ab');
});

test('unknown things render empty, never throw', () => {
  expect(renderTemplate('{{ nothing }}x', ctx)).toBe('x');
  expect(renderTemplate('{{ 1 + }}', ctx)).toBe('');
  expect(renderTemplate('{{ unknown_fn(1) }}', ctx)).toBe('');
  expect(renderTemplate('{{ state | nosuchfilter }}', ctx)).toBe('');
  expect(renderTemplate('{{ }}', ctx)).toBe('');
  expect(evalExpression('@@', ctx)).toBeUndefined();
  expect(renderTemplate('{{ state }}', { states: {} })).toBe('');
});

test('extra values reach the template', () => {
  expect(renderTemplate('{{ value | round(1) }} of {{ max }}', { states: {}, extra: { value: 3.14159, max: 10 } })).toBe('3.1 of 10');
});
