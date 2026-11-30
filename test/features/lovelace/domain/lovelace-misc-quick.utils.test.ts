import { expect, test } from 'vitest';
import {
  isActive,
  quickElements,
  quickItems,
  rowElementId,
} from '@/features/lovelace/domain/lovelace-misc-quick.utils';

test('rows from ids and objects; rows with nothing to press are dropped', () => {
  expect(
    quickItems([
      'light.a',
      { entity: 'switch.b', name: 'B' },
      { name: 'Nothing' },
      { tap_action: { action: 'navigate', navigation_path: '/x' } },
      7,
      null,
    ]),
  ).toEqual([
    { entity: 'light.a' },
    { entity: 'switch.b', name: 'B' },
    { tap_action: { action: 'navigate', navigation_path: '/x' } },
  ]);
  expect(quickItems(undefined)).toEqual([]);
});

test('an entity row toggles on tap and opens details on hold by default', () => {
  const el = quickElements([{ entity: 'light.a' }], false);
  expect(el['row-0']).toEqual({
    tap_action: { action: 'toggle' },
    hold_action: { action: 'more-info' },
  });
  expect(rowElementId(3)).toBe('row-3');
});

test('own actions win and an action row has no default hold', () => {
  const tap = {
    action: 'perform-action' as const,
    perform_action: 'script.turn_on',
    target: { entity_id: 'script.x' },
  };
  const el = quickElements(
    [
      { tap_action: tap },
      {
        entity: 'light.a',
        hold_action: { action: 'none' as const },
        double_tap_action: { action: 'more-info' as const },
      },
    ],
    false,
  );
  expect(el['row-0']).toEqual({ tap_action: tap });
  expect(el['row-1']).toEqual({
    tap_action: { action: 'toggle' },
    hold_action: { action: 'none' },
    double_tap_action: { action: 'more-info' },
  });
});

test('confirmation applies to taps, per row or for all, and never to none', () => {
  expect(quickElements([{ entity: 'lock.a' }], true)['row-0'].tap_action).toEqual({
    action: 'toggle',
    confirmation: true,
  });
  expect(quickElements([{ entity: 'lock.a', confirm: false }], true)['row-0'].tap_action).toEqual({
    action: 'toggle',
  });
  expect(quickElements([{ entity: 'lock.a', confirm: true }], false)['row-0'].tap_action).toEqual({
    action: 'toggle',
    confirmation: true,
  });
  expect(
    quickElements([{ entity: 'lock.a', tap_action: { action: 'none' } }], true)['row-0'].tap_action,
  ).toEqual({ action: 'none' });
  expect(
    quickElements(
      [{ entity: 'lock.a', tap_action: { action: 'toggle', confirmation: { text: 'Sure?' } } }],
      false,
    )['row-0'].tap_action,
  ).toEqual({ action: 'toggle', confirmation: { text: 'Sure?' } });
});

test('scenes and buttons never glow, lights do while on', () => {
  expect(isActive({ entity_id: 'light.a', state: 'on', attributes: {} })).toBe(true);
  expect(isActive({ entity_id: 'light.a', state: 'off', attributes: {} })).toBe(false);
  expect(
    isActive({ entity_id: 'scene.a', state: '2026-01-01T00:00:00+00:00', attributes: {} }),
  ).toBe(false);
  expect(isActive({ entity_id: 'button.a', state: 'on', attributes: {} })).toBe(false);
  expect(isActive(undefined)).toBe(false);
});
