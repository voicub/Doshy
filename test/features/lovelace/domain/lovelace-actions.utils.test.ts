import { expect, test } from 'vitest';
import { DOUBLE_TAP_MS, HOLD_MS, TAP_SLOP, isDoubleTap, planAction, pressGesture, safeUrl, sceneService, toggleService } from '@/features/lovelace/domain/lovelace-actions.utils';
import { ent } from '@test/support/lovelace-fixtures';

test('gestures: a press is a tap, a hold or a drag; a second tap soon after is a double tap', () => {
  expect(pressGesture(100, 2)).toBe('tap');
  expect(pressGesture(HOLD_MS, 0)).toBe('hold');
  expect(pressGesture(50, TAP_SLOP + 1)).toBe('drag');
  expect(pressGesture(HOLD_MS + 100, TAP_SLOP + 1)).toBe('drag');
  expect(isDoubleTap(null, 1000)).toBe(false);
  expect(isDoubleTap(1000, 1000 + DOUBLE_TAP_MS)).toBe(true);
  expect(isDoubleTap(1000, 1000 + DOUBLE_TAP_MS + 1)).toBe(false);
});

test('toggle picks the service Home Assistant uses by domain and state', () => {
  expect(toggleService('light.a', 'on')).toEqual({ domain: 'homeassistant', service: 'turn_off' });
  expect(toggleService('light.a', 'off')).toEqual({ domain: 'homeassistant', service: 'turn_on' });
  expect(toggleService('cover.a', 'open')).toEqual({ domain: 'cover', service: 'close_cover' });
  expect(toggleService('cover.a', 'closed')).toEqual({ domain: 'cover', service: 'open_cover' });
  expect(toggleService('lock.a', 'locked')).toEqual({ domain: 'lock', service: 'unlock' });
  expect(toggleService('scene.a', 'scening')).toEqual({ domain: 'scene', service: 'turn_on' });
  expect(toggleService('button.a', 'unknown')).toEqual({ domain: 'button', service: 'press' });
});

test('scene service by domain', () => {
  expect(sceneService('scene.a').service).toBe('turn_on');
  expect(sceneService('script.a')).toEqual({ domain: 'script', service: 'turn_on' });
  expect(sceneService('automation.a')).toEqual({ domain: 'automation', service: 'trigger' });
  expect(sceneService('light.a')).toEqual({ domain: 'homeassistant', service: 'toggle' });
});

test('urls: only web and in page addresses', () => {
  expect(safeUrl('https://example.com/x')).toBe('https://example.com/x');
  expect(safeUrl('/lovelace/0')).toBe('/lovelace/0');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', 'ftp://a', '', undefined, 'https://a b']) expect(safeUrl(bad)).toBeNull();
});

test('planAction: none, more-info, toggle, fallback, scene, services, navigate, url', () => {
  const on = ent('light.a', 'on');
  expect(planAction(undefined, undefined, 'light.a').plan.kind).toBe('none');
  expect(planAction({ action: 'none' }, { action: 'toggle' }, 'light.a').plan.kind).toBe('none');
  expect(planAction(undefined, { action: 'more-info' }, 'light.a').plan).toEqual({ kind: 'more-info', entity: 'light.a' });
  expect(planAction({ action: 'more-info' }, undefined, undefined).plan.kind).toBe('none');
  expect(planAction({ action: 'toggle' }, undefined, 'light.a', on).plan).toEqual({ kind: 'service', domain: 'homeassistant', service: 'turn_off', data: {}, target: { entity_id: 'light.a' } });
  expect(planAction({ action: 'toggle' }, undefined, 'sensor.t').plan).toEqual({ kind: 'more-info', entity: 'sensor.t' }); // a sensor has nothing to toggle
  expect(planAction({ action: 'toggle', entity: 'switch.b' }, undefined, 'light.a').plan).toMatchObject({ target: { entity_id: 'switch.b' } });
  expect(planAction({ action: 'doshy-scene' }, undefined, 'scene.x').plan).toMatchObject({ domain: 'scene', service: 'turn_on' });
  expect(planAction({ action: 'perform-action', perform_action: 'light.turn_on', data: { brightness: 5 }, target: { entity_id: 'light.a' } }, undefined, undefined).plan).toEqual({ kind: 'service', domain: 'light', service: 'turn_on', data: { brightness: 5 }, target: { entity_id: 'light.a' } });
  expect(planAction({ action: 'call-service', service: 'script.run' }, undefined, undefined).plan).toMatchObject({ domain: 'script', service: 'run', data: {} });
  expect(planAction({ action: 'perform-action', perform_action: 'nodot' }, undefined, undefined).plan.kind).toBe('none');
  expect(planAction({ action: 'perform-action' }, undefined, undefined).plan.kind).toBe('none');
  expect(planAction({ action: 'navigate', navigation_path: '/lovelace/1' }, undefined, undefined).plan).toEqual({ kind: 'navigate', path: '/lovelace/1' });
  expect(planAction({ action: 'navigate', navigation_path: 'x' }, undefined, undefined).plan.kind).toBe('none');
  expect(planAction({ action: 'url', url_path: 'javascript:alert(1)' }, undefined, undefined).plan.kind).toBe('none');
  expect(planAction({ action: 'url', url_path: 'https://a.b' }, undefined, undefined).plan).toEqual({ kind: 'url', url: 'https://a.b' });
  expect(planAction({ action: 'nonsense' as never }, undefined, 'light.a').plan.kind).toBe('none');
});

test('confirmation text', () => {
  expect(planAction({ action: 'more-info', confirmation: true }, undefined, 'light.a').confirm).toBe('Are you sure?');
  expect(planAction({ action: 'more-info', confirmation: { text: 'Sure?' } }, undefined, 'light.a').confirm).toBe('Sure?');
  expect(planAction({ action: 'more-info' }, undefined, 'light.a').confirm).toBeUndefined();
});
