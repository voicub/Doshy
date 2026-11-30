import { expect, test } from 'vitest';
import {
  canColor,
  canDim,
  canTemp,
  countOn,
  countText,
  currentHs,
  currentKelvin,
  dragPctX,
  glowLevel,
  kelvinRange,
  kelvinToSlider,
  masterPlan,
  paletteFor,
  pctOf,
  readableInk,
  sliderToKelvin,
  sortLights,
  stepPct,
  wheelColorAt,
  wheelThumb,
} from '@/features/lovelace/domain/lovelace-home-light.utils';
import { ent, statesOf } from '@test/support/lovelace-fixtures';

const lamp = ent('light.lamp', 'on', {
  brightness: 128,
  supported_color_modes: ['color_temp'],
  min_color_temp_kelvin: 2000,
  max_color_temp_kelvin: 6500,
  color_temp_kelvin: 3000,
});
const rgb = ent('light.rgb', 'on', {
  brightness: 255,
  supported_color_modes: ['hs'],
  hs_color: [200, 80],
});
const plain = ent('light.plain', 'off', { supported_color_modes: ['onoff'] });

test('horizontal dragging dims in proportion to the width and stays inside 1..100', () => {
  expect(dragPctX(50, 0, 300)).toBe(50);
  expect(dragPctX(50, 150, 300)).toBe(100);
  expect(dragPctX(50, -150, 300)).toBe(1);
  expect(dragPctX(50, 60, 300)).toBe(70);
  expect(dragPctX(0, 50, 10)).toBeGreaterThan(1);
  expect(dragPctX(50, 1e9, 300)).toBe(100);
});

test('arrow keys step the brightness and stop at the ends', () => {
  expect(stepPct(50, 1)).toBe(55);
  expect(stepPct(50, -1)).toBe(45);
  expect(stepPct(99, 1)).toBe(100);
  expect(stepPct(2, -1)).toBe(1);
});

test('brightness percent: off and unknown give null', () => {
  expect(pctOf(lamp)).toBe(50);
  expect(pctOf(plain)).toBeNull();
  expect(pctOf(ent('light.x', 'on'))).toBeNull();
  expect(pctOf(undefined)).toBeNull();
});

test('glow follows brightness: off is dark, dim is faint, full is full', () => {
  expect(glowLevel(false, 80)).toBe(0);
  expect(glowLevel(true, 1)).toBeLessThan(glowLevel(true, 50));
  expect(glowLevel(true, 100)).toBe(1);
  expect(glowLevel(true, null)).toBe(1);
  expect(glowLevel(true, 500)).toBe(1);
});

test('capabilities are read from the colour modes', () => {
  expect(canDim(lamp)).toBe(true);
  expect(canDim(plain)).toBe(false);
  expect(canDim(ent('switch.s', 'on', { brightness: 5 }))).toBe(false);
  expect([canColor(lamp), canColor(rgb), canTemp(lamp), canTemp(rgb)]).toEqual([
    false,
    true,
    true,
    false,
  ]);
  expect(canColor(undefined)).toBe(false);
});

test('colour temperature range and current value, in Kelvin or mireds', () => {
  expect(kelvinRange(lamp)).toEqual([2000, 6500]);
  expect(
    kelvinRange(ent('light.x', 'on', { min_color_temp_kelvin: 6500, max_color_temp_kelvin: 2000 })),
  ).toEqual([2000, 6500]);
  expect(kelvinRange(undefined)).toEqual([2000, 6500]);
  expect(currentKelvin(lamp)).toBe(3000);
  expect(currentKelvin(ent('light.x', 'on', { color_temp: 250 }))).toBe(4000);
  expect(currentKelvin(ent('light.x', 'on'))).toBeNull();
});

test('the colour temperature slider runs warm to cool and round trips', () => {
  expect(kelvinToSlider(2000, 2000, 6500)).toBe(0);
  expect(kelvinToSlider(6500, 2000, 6500)).toBe(1);
  expect(kelvinToSlider(100, 2000, 6500)).toBe(0);
  expect(kelvinToSlider(Number.NaN, 2000, 6500)).toBe(0);
  expect(kelvinToSlider(3000, 6500, 2000)).toBe(0);
  const mid = kelvinToSlider(3000, 2000, 6500);
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(0.5);
  expect(sliderToKelvin(mid, 2000, 6500)).toBe(3000);
  expect(sliderToKelvin(0, 2000, 6500)).toBe(2000);
  expect(sliderToKelvin(1, 2000, 6500)).toBe(6500);
  expect(sliderToKelvin(7, 2000, 6500)).toBe(6500);
  expect(sliderToKelvin(Number.NaN, 2000, 6500)).toBe(2000);
});

test('the colour wheel gives hue clockwise from the top and saturation from the centre', () => {
  expect(wheelColorAt(100, 100, 100, 0, 100)).toEqual({ h: 0, s: 100 });
  expect(wheelColorAt(100, 100, 200, 100, 100)).toEqual({ h: 90, s: 100 });
  expect(wheelColorAt(100, 100, 100, 200, 100)).toEqual({ h: 180, s: 100 });
  expect(wheelColorAt(100, 100, 0, 100, 100)).toEqual({ h: 270, s: 100 });
  expect(wheelColorAt(100, 100, 100, 100, 100).s).toBe(0);
  expect(wheelColorAt(100, 100, 500, 100, 100).s).toBe(100);
  expect(wheelColorAt(100, 100, 150, 100, 0).s).toBe(0);
});

test('the wheel thumb is the inverse of the wheel pick', () => {
  const t = wheelThumb(90, 50, 100);
  expect(t).toEqual({ x: 50, y: -0 });
  const back = wheelColorAt(0, 0, t.x, t.y, 100);
  expect(back).toEqual({ h: 90, s: 50 });
  expect(wheelThumb(0, 100, 80)).toEqual({ x: 0, y: -80 });
  expect(currentHs(rgb)).toEqual({ h: 200, s: 80 });
  expect(currentHs(lamp)).toBeNull();
});

test('the palette follows what the light can do', () => {
  const temp = paletteFor(lamp);
  expect(temp.every((c) => 'color_temp_kelvin' in c.data)).toBe(true);
  expect(temp.length).toBeGreaterThan(0);
  const col = paletteFor(rgb);
  expect(col.some((c) => 'hs_color' in c.data)).toBe(true);
  expect(col.some((c) => 'rgb_color' in c.data)).toBe(true);
  expect(paletteFor(plain)).toEqual([]);
  expect(paletteFor(undefined)).toEqual([]);
  const narrow = paletteFor(
    ent('light.n', 'on', {
      supported_color_modes: ['color_temp'],
      min_color_temp_kelvin: 2500,
      max_color_temp_kelvin: 4500,
    }),
  );
  expect(narrow.map((c) => c.id)).toEqual(['k2700', 'k4000']);
});

test('text on an orb is dark on bright colours and white on dark ones', () => {
  expect(readableInk([255, 240, 200])).toBe('#17171c');
  expect(readableInk([20, 30, 90])).toBe('#ffffff');
});

test('counts and their words', () => {
  const states = statesOf(lamp, rgb, plain, ent('light.gone', 'unavailable'));
  expect(
    countOn(states, ['light.lamp', 'light.rgb', 'light.plain', 'light.gone', 'light.missing']),
  ).toEqual({ on: 2, total: 5, unavailable: 2 });
  expect(countText({ on: 3, total: 5, unavailable: 0 })).toBe('3 of 5 on');
  expect(countText({ on: 0, total: 5, unavailable: 0 })).toBe('0 of 5 on');
  expect(countText({ on: 1, total: 1, unavailable: 0 })).toBe('On');
  expect(countText({ on: 0, total: 1, unavailable: 0 })).toBe('Off');
  expect(countText({ on: 0, total: 0, unavailable: 0 })).toBe('');
});

test('the room switch turns everything off when anything is on, else everything on, skipping unavailable', () => {
  const states = statesOf(lamp, plain, ent('light.gone', 'unavailable'));
  expect(masterPlan(states, ['light.lamp', 'light.plain', 'light.gone'])).toEqual({
    service: 'turn_off',
    entities: ['light.lamp', 'light.plain'],
  });
  expect(masterPlan(states, ['light.plain', 'light.gone'])).toEqual({
    service: 'turn_on',
    entities: ['light.plain'],
  });
  expect(masterPlan(states, [])).toEqual({ service: 'turn_on', entities: [] });
});

test('lights sort as configured, lit first, by name or by brightness, and never mutate the input', () => {
  const states = statesOf(
    ent('light.b', 'off', { friendly_name: 'Bravo' }),
    ent('light.a', 'on', { friendly_name: 'Alpha', brightness: 51 }),
    ent('light.c', 'on', { friendly_name: 'Charlie', brightness: 255 }),
    ent('light.d', 'on', { friendly_name: 'Delta' }),
  );
  const rows = ['light.b', 'light.a', 'light.c', 'light.d'].map((entity) => ({ entity }));
  const ids = (mode: Parameters<typeof sortLights>[2]) =>
    sortLights(rows, states, mode).map((r) => r.entity);
  expect(ids('none')).toEqual(['light.b', 'light.a', 'light.c', 'light.d']);
  expect(ids(undefined)).toEqual(['light.b', 'light.a', 'light.c', 'light.d']);
  expect(ids('on_first')).toEqual(['light.a', 'light.c', 'light.d', 'light.b']);
  expect(ids('name')).toEqual(['light.a', 'light.b', 'light.c', 'light.d']);
  expect(ids('brightness')).toEqual(['light.c', 'light.d', 'light.a', 'light.b']);
  expect(rows[0].entity).toBe('light.b');
  expect(
    sortLights([{ entity: 'light.b', name: 'Zed' }, { entity: 'light.a' }], states, 'name').map(
      (r) => r.entity,
    ),
  ).toEqual(['light.a', 'light.b']);
});
