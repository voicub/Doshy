import { expect, test } from 'vitest';
import {
  bearingDegrees,
  compassText,
  conditionsOf,
  degreesText,
  isNight,
  sceneOf,
  uvLevel,
} from '@/features/lovelace/domain/lovelace-media-weather.utils';

const ent = (state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: 'weather.home',
  state,
  attributes,
});

test('every Home Assistant condition maps to a scene', () => {
  const kinds: Record<string, string> = {
    sunny: 'sun',
    'clear-night': 'night',
    partlycloudy: 'sun',
    cloudy: 'clouds',
    fog: 'fog',
    rainy: 'rain',
    pouring: 'rain',
    hail: 'rain',
    lightning: 'storm',
    'lightning-rainy': 'storm',
    snowy: 'snow',
    'snowy-rainy': 'snow',
    windy: 'clouds',
    'windy-variant': 'clouds',
    exceptional: 'storm',
  };
  for (const [condition, kind] of Object.entries(kinds))
    expect(sceneOf(condition, false).kind, condition).toBe(kind);
});

test('a sunny or partly cloudy day turns into night after dark, rain does not', () => {
  expect(sceneOf('sunny', true).kind).toBe('night');
  expect(sceneOf('partlycloudy', true)).toMatchObject({
    kind: 'night',
    partly: true,
    label: 'Partly cloudy night',
  });
  expect(sceneOf('rainy', true).kind).toBe('rain');
  expect(sceneOf('partlycloudy', false)).toMatchObject({ kind: 'sun', partly: true });
});

test('intensity and wind describe heavier scenes', () => {
  expect(sceneOf('pouring', false).intensity).toBe(2);
  expect(sceneOf('rainy', false).intensity).toBe(1);
  expect(sceneOf('windy', false).windy).toBe(true);
  expect(sceneOf('sunny', false).windy).toBe(false);
});

test('an unknown or missing condition is plain clouds with readable words', () => {
  expect(sceneOf('tornado-warning', false)).toMatchObject({
    kind: 'clouds',
    label: 'Tornado warning',
  });
  expect(sceneOf(undefined, false)).toMatchObject({ kind: 'clouds', label: 'No data' });
  expect(sceneOf(42, false).kind).toBe('clouds');
});

test('night follows the sun entity, else the clock', () => {
  expect(isNight(ent('below_horizon'), Date.parse('2026-06-01T12:00:00'))).toBe(true);
  expect(isNight(ent('above_horizon'), Date.parse('2026-06-01T03:00:00'))).toBe(false);
  expect(isNight(undefined, new Date(2026, 5, 1, 3).getTime())).toBe(true);
  expect(isNight(undefined, new Date(2026, 5, 1, 13).getTime())).toBe(false);
  expect(isNight(undefined, new Date(2026, 5, 1, 21).getTime())).toBe(true);
});

test('the wind bearing is read from degrees, text numbers and cardinals', () => {
  expect(bearingDegrees(240)).toBe(240);
  expect(bearingDegrees(-90)).toBe(270);
  expect(bearingDegrees(450)).toBe(90);
  expect(bearingDegrees('180')).toBe(180);
  expect(bearingDegrees('SW')).toBe(225);
  expect(bearingDegrees('nne')).toBe(22.5);
  expect(bearingDegrees('windy')).toBeNull();
  expect(bearingDegrees('')).toBeNull();
  expect(bearingDegrees(null)).toBeNull();
  expect(bearingDegrees(NaN)).toBeNull();
});

test('degrees read as a compass point', () => {
  expect(compassText(0)).toBe('N');
  expect(compassText(225)).toBe('SW');
  expect(compassText(359)).toBe('N');
  expect(compassText(-90)).toBe('W');
  expect(compassText(100)).toBe('E');
});

test('the UV scale has the WHO words, colours and gauge position', () => {
  expect(uvLevel(0).label).toBe('Low');
  expect(uvLevel(2.9).label).toBe('Low');
  expect(uvLevel(3).label).toBe('Moderate');
  expect(uvLevel(7.9).label).toBe('High');
  expect(uvLevel(8).label).toBe('Very high');
  expect(uvLevel(11).label).toBe('Extreme');
  expect(uvLevel(30).fraction).toBe(1);
  expect(uvLevel(-2)).toMatchObject({ label: 'Low', fraction: 0 });
  expect(uvLevel(5.5).fraction).toBeCloseTo(0.5, 6);
});

test('the readings keep the units Home Assistant converted them to', () => {
  const c = conditionsOf(
    ent('sunny', {
      temperature: 72,
      temperature_unit: '°F',
      apparent_temperature: '70',
      humidity: 40,
      wind_speed: 9,
      wind_speed_unit: 'mph',
      wind_bearing: 'SW',
      pressure: 29.9,
      pressure_unit: 'inHg',
      uv_index: 6,
      visibility: 10,
      visibility_unit: 'mi',
      dew_point: 50,
      cloud_coverage: 20,
    }),
  );
  expect(c).toMatchObject({
    condition: 'sunny',
    temperature: { value: 72, unit: '°F' },
    feels: { value: 70, unit: '°F' },
    humidity: 40,
    wind: { value: 9, unit: 'mph' },
    bearing: 225,
    pressure: { value: 29.9, unit: 'inHg' },
    uv: 6,
    visibility: { value: 10, unit: 'mi' },
    dew: { value: 50, unit: '°F' },
    clouds: 20,
  });
});

test('missing readings are null and the unit falls back', () => {
  const c = conditionsOf(ent('cloudy', { temperature: 12 }), '°F');
  expect(c.temperature).toEqual({ value: 12, unit: '°F' });
  expect(c).toMatchObject({
    feels: null,
    humidity: null,
    wind: null,
    bearing: null,
    pressure: null,
    uv: null,
  });
  expect(conditionsOf(undefined).temperature).toBeNull();
  expect(conditionsOf(ent('x', { temperature: 'warm', humidity: '' })).temperature).toBeNull();
});

test('temperatures read as rounded degrees', () => {
  expect(degreesText({ value: 17.6, unit: '°C' })).toBe('18°');
  expect(degreesText({ value: -0.4, unit: '°C' }, true)).toBe('0°C');
  expect(degreesText({ value: 72, unit: '°F' }, true)).toBe('72°F');
  expect(degreesText(null)).toBe('');
});
