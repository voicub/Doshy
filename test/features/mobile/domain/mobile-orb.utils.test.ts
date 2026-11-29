import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  DRAG_SLOP,
  WARM_WHITE,
  dragPct,
  hsToRgb,
  kelvinToRgb,
  lightRgb,
  mixRgb,
  orbOf,
  pressKind,
  rgbVar,
  roomOrb,
} from '@/features/mobile/domain/mobile-orb.utils';

const light = (state: string, attributes: HAState['attributes'] = {}): HAState => ({
  entity_id: 'light.x',
  state,
  attributes,
});

test('warm white is redder than cool white and daylight is near white', () => {
  const warm = kelvinToRgb(2700);
  const cool = kelvinToRgb(6500);
  assert.ok(warm[0] > warm[2] + 80);
  assert.ok(cool[2] >= 250 && cool[0] >= 250);
  assert.deepEqual(kelvinToRgb(NaN), kelvinToRgb(3000));
});

test('hue and saturation make the primary colours', () => {
  assert.deepEqual(hsToRgb(0, 100), [255, 0, 0]);
  assert.deepEqual(hsToRgb(120, 100), [0, 255, 0]);
  assert.deepEqual(hsToRgb(240, 100), [0, 0, 255]);
  assert.deepEqual(hsToRgb(200, 0), [255, 255, 255]);
});

test('a light shines its rgb, else its hue, else its temperature, else warm white', () => {
  assert.deepEqual(lightRgb(light('on', { rgb_color: [10, 20, 300] })), [10, 20, 255]);
  assert.deepEqual(lightRgb(light('on', { hs_color: [0, 100] })), [255, 0, 0]);
  assert.deepEqual(lightRgb(light('on', { color_temp_kelvin: 6500 })), kelvinToRgb(6500));
  assert.deepEqual(lightRgb(light('on')), WARM_WHITE);
  assert.deepEqual(lightRgb(undefined), WARM_WHITE);
  assert.deepEqual(
    lightRgb(light('on', { rgb_color: ['a'] as unknown as [number, number, number] })),
    WARM_WHITE,
  );
});

test('an orb is dark when off and follows the brightness when on', () => {
  assert.equal(orbOf(light('off')).level, 0);
  assert.equal(orbOf(light('on', { brightness: 255 })).level, 1);
  assert.equal(orbOf(light('on', { brightness: 128 })).level, 0.5);
  assert.equal(orbOf(undefined).on, false);
});

test('a room orb mixes the lit lights only', () => {
  const red = light('on', { rgb_color: [255, 0, 0], brightness: 255 });
  const blue = light('on', { rgb_color: [0, 0, 255], brightness: 128 });
  const off = light('off', { rgb_color: [0, 255, 0] });
  const orb = roomOrb([red, blue, off, undefined]);
  assert.equal(orb.on, true);
  assert.deepEqual(orb.rgb, [128, 0, 128]);
  assert.equal(orb.level, 0.75);
  assert.deepEqual(roomOrb([off]), { on: false, rgb: WARM_WHITE, level: 0 });
  assert.deepEqual(mixRgb([]), WARM_WHITE);
});

test('the colour is exposed as three numbers for rgb(var(--x) / a)', () => {
  assert.equal(rgbVar([1, 2, 3]), '1 2 3');
});

test('dragging up brightens, down dims, and never leaves 1..100', () => {
  assert.equal(dragPct(50, 0), 50);
  assert.ok(dragPct(50, -40) > 50);
  assert.ok(dragPct(50, 40) < 50);
  assert.equal(dragPct(50, -1000), 100);
  assert.equal(dragPct(50, 1000), 1);
});

test('a press is a tap, a long press or a drag', () => {
  assert.equal(pressKind(100, 0), 'tap');
  assert.equal(pressKind(100, DRAG_SLOP - 1), 'tap');
  assert.equal(pressKind(800, 2), 'long');
  assert.equal(pressKind(100, DRAG_SLOP), 'drag');
  assert.equal(pressKind(900, 40), 'drag');
});
