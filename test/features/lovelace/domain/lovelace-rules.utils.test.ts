import { expect, test } from 'vitest';
import type { RuleConfig } from '@/features/lovelace/domain/lovelace-config.model';
import { compareValue, matchingRules, ruleHolds, ruleStyle } from '@/features/lovelace/domain/lovelace-rules.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

test('numbers compare as numbers, text as lower case text', () => {
  expect(compareValue('=', '20', 20)).toBe(true);
  expect(compareValue('=', 'ON', 'on')).toBe(true);
  expect(compareValue('!=', 'on', 'off')).toBe(true);
  expect(compareValue('<', '5', 10)).toBe(true);
  expect(compareValue('<', 'abc', 10)).toBe(false);
  expect(compareValue('>=', 10, 10)).toBe(true);
  expect(compareValue('<=', 11, 10)).toBe(false);
  expect(compareValue('>', null, 1)).toBe(false);
});

test('in, between and contains', () => {
  expect(compareValue('in', 'heat', ['heat', 'cool'])).toBe(true);
  expect(compareValue('in', 'Cool', 'heat, cool')).toBe(true); // case and spaces around the commas do not matter
  expect(compareValue('in', 'cool', 'heat,cool')).toBe(true);
  expect(compareValue('between', 5, 1, 10)).toBe(true);
  expect(compareValue('between', 15, 1, 10)).toBe(false);
  expect(compareValue('between', 5, 10, 1)).toBe(true);
  expect(compareValue('between', 5, 1, undefined)).toBe(false);
  expect(compareValue('contains', 'Living Room', 'room')).toBe(true);
});

const states = statesOf(ent('sensor.t', '25', { unit: 'x', level: 3 }), ent('light.a', 'on'));

test('a rule reads the state, an attribute, another entity, and a missing one never holds', () => {
  const own = states['sensor.t'];
  expect(ruleHolds({ operator: '>', value: 20 }, states, own)).toBe(true);
  expect(ruleHolds({ attribute: 'level', operator: '=', value: 3 }, states, own)).toBe(true);
  expect(ruleHolds({ entity: 'light.a', value: 'on' }, states, own)).toBe(true);
  expect(ruleHolds({ entity: 'light.nope', value: 'on' }, states, own)).toBe(false);
  expect(ruleHolds({ value: 'on' }, states, undefined)).toBe(false);
});

test('matching rules merge in order, wildcard first, later wins, empty values ignored', () => {
  const rules: RuleConfig[] = [
    { operator: '>', value: 20, element: 'icon', style: { color: 'red', glow: 10 } },
    { operator: '>', value: 10, element: '*', style: { opacity: 0.5, color: 'blue' } },
    { operator: '>', value: 22, element: 'icon', style: { color: 'orange', glow: undefined, text: '' } },
    { operator: '<', value: 0, element: 'icon', style: { color: 'never' } },
  ];
  const m = matchingRules(rules, states, states['sensor.t']);
  expect(m).toHaveLength(3);
  expect(ruleStyle(m, 'icon')).toEqual({ opacity: 0.5, color: 'orange', glow: 10 });
  expect(ruleStyle(m, 'name')).toEqual({ opacity: 0.5, color: 'blue' });
  expect(ruleStyle(m, 'card')).toEqual({ opacity: 0.5, color: 'blue' });
  expect(matchingRules(undefined, states)).toEqual([]);
});

test('a rule with no element styles the card', () => {
  const m = matchingRules([{ value: 25, style: { glow: 40 } }], states, states['sensor.t']);
  expect(ruleStyle(m, 'card')).toEqual({ glow: 40 });
});
