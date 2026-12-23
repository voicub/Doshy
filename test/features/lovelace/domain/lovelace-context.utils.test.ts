import { expect, test } from 'vitest';
import { BUTTON_SPEC } from '@/features/lovelace/domain/doshy-button.spec';
import { CardContext, type ContextEnv } from '@/features/lovelace/domain/lovelace-context.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const states = statesOf(ent('light.a', 'on', { friendly_name: 'Lamp <b>', brightness: 255, rgb_color: [255, 0, 0] }), ent('sensor.t', '25', { unit_of_measurement: '°C' }));
const env = (over: Partial<ContextEnv> = {}): ContextEnv => ({ stateIcon: false, jinja: new Map(), wanted: new Map(), ...over });
const make = (cfg: Record<string, unknown>, e = env()) => new CardContext({ type: 'custom:doshy-button', ...cfg }, states, BUTTON_SPEC, e);

test('style precedence: spec defaults, then elements.<id>, then matching rules', () => {
  const spec = { ...BUTTON_SPEC, elements: BUTTON_SPEC.elements.map((e) => (e.id === 'name' ? { ...e, defaults: { font_size: 12, color: 'red' } } : e)) };
  const ctx = new CardContext({ type: 'x', entity: 'sensor.t', elements: { name: { color: 'blue', opacity: 0.5 } }, rules: [{ operator: '>', value: 20, element: 'name', style: { color: 'green' } }] }, states, spec, env());
  expect(ctx.style('name')).toEqual({ font_size: 12, color: 'green', opacity: 0.5 });
  expect(ctx.style('state')).toEqual({});
});

test('empty strings in the config do not blank a default', () => {
  const ctx = make({ entity: 'light.a', elements: { icon: { color: '' } } });
  expect(ctx.style('icon').color).toBeUndefined();
});

test('names: the card name for its own entity, the friendly name otherwise', () => {
  expect(make({ entity: 'light.a', name: 'Mine' }).name()).toBe('Mine');
  expect(make({ entity: 'light.a' }).name()).toBe('Lamp <b>');
  expect(make({ entity: 'light.a', name: 'Mine' }).name('sensor.t')).toBe('t');
});

test('text is rendered and escaped', () => {
  const ctx = make({ entity: 'light.a', elements: { name: { text: '{{ name }} & {{ attr.brightness }}' } } });
  expect(ctx.text('name', 'x')).toBe('Lamp &lt;b&gt; &amp; 255');
  expect(ctx.text('state', 'a "quote"')).toBe('a &quot;quote&quot;');
});

test('jinja mode asks Home Assistant: the wanted list, the answer when it arrives, the simple rendering meanwhile', () => {
  const e = env();
  const ctx = make({ entity: 'light.a', templating: 'jinja', elements: { name: { text: '{{ state }} now' } } }, e);
  expect(ctx.text('name', 'x')).toBe('on now');
  expect([...e.wanted.values()][0]).toEqual({ template: '{{ state }} now', entity: 'light.a' });
  const answered = env({ jinja: new Map([['|{{ state }} now', 'SERVER']]) });
  expect(make({ entity: 'light.a', templating: 'jinja', elements: { name: { text: '{{ state }} now' } } }, answered).text('name', 'x')).toBe('SERVER');
  const plain = env();
  make({ entity: 'light.a', elements: { name: { text: '{{ state }}' } } }, plain).text('name', 'x');
  expect(plain.wanted.size).toBe(0);
});

test('icons: picture, own icon, card icon, state icon, fallback, hidden', () => {
  expect(make({ entity: 'light.a', elements: { icon: { picture: 'https://x/y.png' } } }).icon('icon')).toContain('<img');
  expect(make({ entity: 'light.a', elements: { icon: { picture: 'javascript:1' } } }).icon('icon')).not.toContain('<img');
  expect(make({ entity: 'light.a', elements: { icon: { icon: 'mdi:star' } } }).icon('icon')).toContain('icon="mdi:star"');
  expect(make({ entity: 'light.a', icon: 'mdi:home' }).icon('icon')).toContain('icon="mdi:home"');
  expect(make({ entity: 'light.a' }, env({ stateIcon: true })).icon('icon')).toContain('ha-state-icon');
  expect(make({ entity: 'light.a' }).icon('icon')).toContain('icon="mdi:lightbulb"');
  expect(make({ entity: 'light.a', elements: { icon: { visible: false } } }).icon('icon')).toBe('');
});

test('a light-like switch is drawn as a lamp even when Home Assistant can draw the state icon, a row icon still wins', () => {
  const sw = statesOf(ent('switch.hall_light', 'on'), ent('switch.kettle', 'on'));
  const ctx = new CardContext({ type: 'custom:doshy-lights' }, sw, BUTTON_SPEC, env({ stateIcon: true }));
  expect(ctx.icon('icon', 'switch.hall_light')).toContain('icon="mdi:ceiling-light"');
  expect(ctx.icon('icon', 'switch.hall_light', 'mdi:star')).toContain('icon="mdi:star"');
  expect(ctx.icon('icon', 'switch.kettle')).toContain('ha-state-icon');
});

test('action attributes and the glow colour', () => {
  const ctx = make({ entity: 'light.a' });
  expect(ctx.act('icon')).toBe('data-act="icon" data-entity="light.a" tabindex="0" role="button"');
  expect(ctx.act('x', 'sensor.t')).toContain('data-entity="sensor.t"');
  expect(ctx.glow()).toBe('rgb(255 0 0)');
  expect(ctx.glow('sensor.t')).toBe('var(--dc-accent)');
});

test('at() combines classes, the animation class and the style', () => {
  const ctx = make({ entity: 'light.a', elements: { icon: { animation: 'pulse', color: '#fff' } } });
  const a = ctx.at('icon', 'big');
  expect(a).toContain('class="big anim-pulse"');
  expect(a).toContain('color:#fff');
});

test('the state in words uses Home Assistant when it offers it', () => {
  expect(make({ entity: 'sensor.t' }).stateText()).toBe('25°C');
  expect(make({ entity: 'sensor.t' }, env({ format: () => 'Twenty five' })).stateText()).toBe('Twenty five');
  expect(make({}).stateText()).toBe('');
});
