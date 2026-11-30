import { expect, test } from 'vitest';
import { BUTTON_SPEC } from '@/features/lovelace/domain/doshy-button.spec';
import { elementFields, fieldItem, flatten, formSchema, getPath, setPath, stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

test('getPath and setPath are immutable and prune empty parents', () => {
  const o = { a: { b: 1 }, c: 2 };
  expect(getPath(o, 'a.b')).toBe(1);
  expect(getPath(o, 'a.x.y')).toBeUndefined();
  const n = setPath(o, 'a.b', 5);
  expect(n).toEqual({ a: { b: 5 }, c: 2 });
  expect(o.a.b).toBe(1);
  expect(setPath(o, 'a.b', undefined)).toEqual({ c: 2 });
  expect(setPath(o, 'd.e.f', 1)).toEqual({ a: { b: 1 }, c: 2, d: { e: { f: 1 } } });
  expect(setPath(o, 'c', '')).toEqual({ a: { b: 1 } });
});

test('a valid config has no problems; extra keys are left alone', () => {
  expect(validateConfig(BUTTON_SPEC, { type: 'custom:doshy-button', entity: 'light.a', view_layout: { x: 1 } })).toEqual([]);
  expect(validateConfig(BUTTON_SPEC, { type: 'custom:doshy-button' })).toEqual([]);
});

test('problems are plain sentences that say what to fix', () => {
  expect(validateConfig(BUTTON_SPEC, 'x')[0]).toContain('needs settings');
  expect(validateConfig(BUTTON_SPEC, { entity: 'Light A' })[0]).toContain('"entity" must be an entity id');
  expect(validateConfig(BUTTON_SPEC, { layout: 'big' })[0]).toContain('one of: vertical, horizontal, compact, icon');
  expect(validateConfig(BUTTON_SPEC, { show_name: 'yes' })[0]).toContain('true or false');
  expect(validateConfig(BUTTON_SPEC, { look: { preset: 'aurora' }, theme: 'purple' })[0]).toContain('"theme" must be one of');
  expect(validateConfig(BUTTON_SPEC, { height: 'tall' })[0]).toContain('must be a number');
  expect(validateConfig(BUTTON_SPEC, { tap_action: { action: 'dance' } })[0]).toContain('needs an action');
});

test('elements: unknown ids and unknown or mistyped settings are named', () => {
  const m = validateConfig(BUTTON_SPEC, { elements: { icon: { color: 'red', opacity: 'high', sparkle: 1 }, nope: {}, name: 5 } });
  expect(m.some((x) => x.includes('elements.icon') && x.includes('"opacity" must be a number'))).toBe(true);
  expect(m.some((x) => x.includes('elements.icon.sparkle is not a style setting'))).toBe(true);
  expect(m.some((x) => x.includes('Unknown element "nope"') && x.includes('icon, icon_bg'))).toBe(true);
  expect(m.some((x) => x.includes('elements.name must be an object'))).toBe(true);
  expect(validateConfig(BUTTON_SPEC, { elements: [] })[0]).toContain('"elements" must be an object');
  expect(validateConfig(BUTTON_SPEC, { elements: { card: { glow: 10, tap_action: { action: 'toggle' } } } })).toEqual([]);
});

test('rules and visibility shapes', () => {
  expect(validateConfig(BUTTON_SPEC, { rules: 'x' })[0]).toContain('"rules" must be a list');
  const m = validateConfig(BUTTON_SPEC, { rules: [{ operator: '~', entity: 'bad', style: 3 }, 5] });
  expect(m.join(' ')).toContain('operator must be one of');
  expect(m.join(' ')).toContain('"entity" must be an entity id');
  expect(m.join(' ')).toContain('"style" must be an object');
  expect(m.join(' ')).toContain('row 2 must be an object');
  expect(validateConfig(BUTTON_SPEC, { rules: [{ operator: '>', value: 1, entity: 'sensor.a', style: { color: 'red' } }] })).toEqual([]);
  expect(validateConfig(BUTTON_SPEC, { visibility: {} })[0]).toContain('"visibility" must be a list');
});

test('list rows are validated field by field', () => {
  const m = validateConfig(BUTTON_SPEC, { rules: [{ operator: '>', value: 1, style: { glow: 'x' } }], visibility: [{ condition: 'weekend' }] });
  expect(m.some((x) => x.includes('visibility') && x.includes('one of: state, numeric_state'))).toBe(true);
});

test('the ha-form schema of fields', () => {
  const f = BUTTON_SPEC.fields.find((x) => x.key === 'entity')!;
  expect(fieldItem(f)).toEqual({ name: 'entity', selector: { entity: {} } });
  expect(fieldItem({ key: 'a', kind: 'entities', label: 'A', domains: ['light'] })).toEqual({ name: 'a', selector: { entity: { multiple: true, domain: ['light'] } } });
  expect(fieldItem({ key: 'a', kind: 'slider', label: 'A', min: 0, max: 1, step: 0.1 })).toEqual({ name: 'a', selector: { number: { min: 0, max: 1, step: 0.1, mode: 'slider' } } });
  expect(fieldItem({ key: 'a', kind: 'select', label: 'A', choices: [{ value: 'x', label: 'X' }], default: 'x' })).toEqual({ name: 'a', default: 'x', selector: { select: { mode: 'dropdown', options: [{ value: 'x', label: 'X' }] } } });
  expect(fieldItem({ key: 'a', kind: 'list', label: 'A' })).toBeNull();
  expect(fieldItem({ key: 'a', kind: 'action', label: 'A' })).toEqual({ name: 'a', selector: { ui_action: {} } });
  expect(formSchema(BUTTON_SPEC.fields).every((x) => 'name' in x)).toBe(true);
});

test('element forms list each field once, in group order, with actions', () => {
  const icon = BUTTON_SPEC.elements.find((e) => e.id === 'icon')!;
  const keys = elementFields(icon).map((x) => x.key);
  expect(keys).toContain('icon');
  expect(keys).toContain('animation');
  expect(keys).toContain('tap_action');
  expect(new Set(keys).size).toBe(keys.length);
  const card = BUTTON_SPEC.elements.find((e) => e.id === 'card')!;
  expect(elementFields(card).map((x) => x.key)).toContain('glow');
});

test('flatten reads dotted keys', () => {
  expect(flatten({ look: { palette: { accent: '#fff' } }, entity: 'a.b' }, BUTTON_SPEC.fields)).toEqual({ entity: 'a.b', 'look.palette.accent': '#fff' });
});

test('the stub config picks real, live entities', () => {
  const states = statesOf(ent('light.a', 'unavailable'), ent('light.b', 'on'), ent('switch.c', 'off'));
  expect(stubConfig(BUTTON_SPEC, { states })).toEqual({ type: 'custom:doshy-button', entity: 'light.b' });
  expect(stubConfig(BUTTON_SPEC, undefined)).toEqual({ type: 'custom:doshy-button' });
  expect(stubConfig(BUTTON_SPEC, { states: {} })).toEqual({ type: 'custom:doshy-button' });
});
