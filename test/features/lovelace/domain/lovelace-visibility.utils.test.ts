import { expect, test } from 'vitest';
import { conditionEntities, conditionMet, conditionsMet } from '@/features/lovelace/domain/lovelace-visibility.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const ctx = { states: statesOf(ent('light.a', 'on', { level: 4 }), ent('sensor.t', '21.5'), ent('sensor.limit', '20')), user: { id: 'u1' }, media: (q: string) => q === '(min-width: 800px)' };

test('no conditions shows the card; all must hold', () => {
  expect(conditionsMet(undefined, ctx)).toBe(true);
  expect(conditionsMet([], ctx)).toBe(true);
  expect(conditionsMet([{ condition: 'state', entity: 'light.a', state: 'on' }, { condition: 'state', entity: 'light.a', state_not: 'off' }], ctx)).toBe(true);
  expect(conditionsMet([{ condition: 'state', entity: 'light.a', state: 'on' }, { condition: 'state', entity: 'light.a', state: 'off' }], ctx)).toBe(false);
});

test('state: lists, attributes, missing entity is false', () => {
  expect(conditionMet({ condition: 'state', entity: 'light.a', state: ['off', 'on'] }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'state', entity: 'light.a', attribute: 'level', state: '4' }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'state', entity: 'light.zzz', state: 'on' }, ctx)).toBe(false);
});

test('numeric_state with numbers, strings and entity limits', () => {
  expect(conditionMet({ condition: 'numeric_state', entity: 'sensor.t', above: 20, below: 30 }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'numeric_state', entity: 'sensor.t', above: 'sensor.limit' }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'numeric_state', entity: 'sensor.t', below: 21 }, ctx)).toBe(false);
  expect(conditionMet({ condition: 'numeric_state', entity: 'light.a', above: 1 }, ctx)).toBe(false);
});

test('screen, user, and, or, not', () => {
  expect(conditionMet({ condition: 'screen', media_query: '(min-width: 800px)' }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'screen', media_query: '(max-width: 1px)' }, ctx)).toBe(false);
  expect(conditionMet({ condition: 'user', users: ['u1', 'u2'] }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'user', users: 'u2, u1' }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'user', users: ['u2'] }, { ...ctx, user: undefined })).toBe(false);
  const on = { condition: 'state', entity: 'light.a', state: 'on' } as const;
  const off = { condition: 'state', entity: 'light.a', state: 'off' } as const;
  expect(conditionMet({ condition: 'and', conditions: [on, off] }, ctx)).toBe(false);
  expect(conditionMet({ condition: 'or', conditions: [on, off] }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'not', conditions: [off] }, ctx)).toBe(true);
  expect(conditionMet({ condition: 'not', conditions: [on, off] }, ctx)).toBe(false);
});

test('entities read by a condition list, nested too', () => {
  expect(conditionEntities([{ condition: 'state', entity: 'a.b' }, { condition: 'or', conditions: [{ condition: 'state', entity: 'c.d' }] }])).toEqual(['a.b', 'c.d']);
  expect(conditionEntities(undefined)).toEqual([]);
});
