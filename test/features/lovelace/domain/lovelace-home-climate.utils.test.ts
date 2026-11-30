import { expect, test } from 'vitest';
import {
  climateModel,
  humidifierModel,
  hvacTone,
  modeIcon,
  modeLabel,
  setpointReported,
  tempText,
  withLimits,
} from '@/features/lovelace/domain/lovelace-home-climate.utils';
import { ent } from '@test/support/lovelace-fixtures';

const heat = ent('climate.a', 'heat', {
  current_temperature: 20.4,
  temperature: 21.5,
  min_temp: 7,
  max_temp: 30,
  target_temp_step: 0.5,
  hvac_action: 'heating',
  hvac_modes: ['off', 'heat', 'auto'],
  preset_modes: ['home', 'away'],
  preset_mode: 'home',
  fan_modes: ['auto', 'low'],
  fan_mode: 'auto',
  current_humidity: 46,
});

test('a heating thermostat is read into a model', () => {
  const m = climateModel(heat);
  expect(m).toMatchObject({
    unavailable: false,
    off: false,
    current: 20.4,
    target: 21.5,
    low: null,
    high: null,
    dual: false,
    adjustable: true,
    mode: 'heat',
    action: 'heating',
    step: 0.5,
    min: 7,
    max: 30,
    humidity: 46,
    preset: 'home',
    fan: 'auto',
  });
  expect(m.modes).toEqual(['off', 'heat', 'auto']);
  expect(m.presets).toEqual(['home', 'away']);
  expect(m.fanModes).toEqual(['auto', 'low']);
});

test('heat_cool with two setpoints is dual', () => {
  const m = climateModel(
    ent('climate.d', 'heat_cool', { target_temp_low: 19, target_temp_high: 24, temperature: null }),
  );
  expect(m).toMatchObject({ dual: true, low: 19, high: 24, target: null, adjustable: true });
  const single = climateModel(
    ent('climate.s', 'heat', { target_temp_low: 19, target_temp_high: 24, temperature: 21 }),
  );
  expect(single.dual).toBe(false);
  expect(single.target).toBe(21);
});

test('off and unavailable cannot be adjusted', () => {
  expect(climateModel(ent('climate.o', 'off', { temperature: 20 }))).toMatchObject({
    off: true,
    adjustable: false,
  });
  expect(climateModel(ent('climate.u', 'unavailable'))).toMatchObject({
    unavailable: true,
    adjustable: false,
  });
  expect(climateModel(undefined)).toMatchObject({
    unavailable: true,
    adjustable: false,
    target: null,
    modes: [],
  });
  expect(climateModel(ent('climate.n', 'heat', {}))).toMatchObject({ adjustable: false });
});

test('defaults follow the unit and a broken range is repaired', () => {
  expect(
    climateModel(ent('climate.f', 'heat', { temperature: 70, temperature_unit: '°F' })),
  ).toMatchObject({ min: 45, max: 95, step: 1, unit: '°F' });
  expect(climateModel(ent('climate.c', 'heat', { temperature: 20 }))).toMatchObject({
    min: 7,
    max: 35,
    step: 0.5,
  });
  const bad = climateModel(
    ent('climate.b', 'heat', { temperature: 20, min_temp: 30, max_temp: 10 }),
  );
  expect(bad.max).toBeGreaterThan(bad.min);
  expect(climateModel(ent('climate.c', 'heat', { temperature: 'x' })).target).toBeNull();
});

test('a humidifier is read with its range', () => {
  expect(
    humidifierModel(
      ent('humidifier.h', 'on', {
        humidity: 55,
        current_humidity: 41,
        min_humidity: 30,
        max_humidity: 70,
      }),
    ),
  ).toEqual({ target: 55, current: 41, min: 30, max: 70, on: true });
  expect(humidifierModel(undefined)).toEqual({
    target: null,
    current: null,
    min: 0,
    max: 100,
    on: false,
  });
});

test('the tone follows what the device does, then its mode, nothing when off', () => {
  expect(hvacTone(climateModel(heat))).toEqual({
    color: '#ff8a3d',
    active: true,
    label: 'Heating',
  });
  expect(
    hvacTone({ mode: 'cool', action: 'cooling', unavailable: false, off: false }),
  ).toMatchObject({ color: '#4aa8ff', active: true });
  expect(hvacTone({ mode: 'heat', action: 'idle', unavailable: false, off: false })).toEqual({
    color: '#ff8a3d',
    active: false,
    label: 'Idle',
  });
  expect(hvacTone({ mode: 'heat_cool', action: '', unavailable: false, off: false })).toMatchObject(
    { active: false, label: 'Heat / cool' },
  );
  expect(hvacTone({ mode: 'off', action: 'off', unavailable: false, off: true })).toEqual({
    color: null,
    active: false,
    label: 'Off',
  });
  expect(hvacTone({ mode: 'unavailable', action: '', unavailable: true, off: false }).label).toBe(
    'Unavailable',
  );
});

test('mode words and icons have a fallback', () => {
  expect(modeLabel('fan_only')).toBe('Fan');
  expect(modeLabel('heat_cool')).toBe('Heat / cool');
  expect(modeLabel('dry')).toBe('Dry');
  expect(modeIcon('heat')).toBe('mdi:fire');
  expect(modeIcon('something')).toBe('mdi:thermostat');
});

test('temperature text uses a decimal only for fractional steps', () => {
  expect(tempText(21.5, 0.5)).toBe('21.5°');
  expect(tempText(21, 0.5)).toBe('21.0°');
  expect(tempText(21, 1)).toBe('21°');
  expect(tempText(20.4, 1)).toBe('20°');
  expect(tempText(20.4, 1, true)).toBe('20.4°');
  expect(tempText(20, 1, true)).toBe('20°');
  expect(tempText(null, 1)).toBe('--');
  expect(tempText(Number.NaN, 1)).toBe('--');
});

test('the card limits narrow the thermostat range and a bad value is ignored', () => {
  const m = climateModel(heat);
  expect(withLimits(m, { min_temp: 16, max_temp: 26, step: 1 })).toMatchObject({
    min: 16,
    max: 26,
    step: 1,
  });
  expect(withLimits(m, {})).toMatchObject({ min: 7, max: 30, step: 0.5 });
  expect(withLimits(m, { min_temp: 40 })).toMatchObject({ min: 40, max: 30 });
  expect(withLimits(m, { step: 0 }).step).toBe(0.5);
  expect(withLimits(m, { step: 'x', min_temp: Number.NaN }).min).toBe(7);
});

test('a sent setpoint counts as reported within half a step', () => {
  const m = { step: 0.5, target: 21.5, low: null, high: null };
  expect(setpointReported(m, { target: 21.5 })).toBe(true);
  expect(setpointReported(m, { target: 22 })).toBe(false);
  expect(setpointReported(m, {})).toBe(true);
  expect(setpointReported(m, { low: 19 })).toBe(false);
});
