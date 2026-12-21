import { describe, expect, test } from 'vitest';
import {
  HIDDEN_VALUE,
  healthAllowed,
  isHealthEntity,
  maskText,
  valuesHidden,
  visiblePeople,
} from '@/features/health/domain/health-privacy.utils';
import {
  defaultHealthSettings,
  parseHealthSettings,
  parseOverrides,
  prefsOf,
} from '@/features/health/domain/health-settings.model';

describe('where health may show', () => {
  test('only on the owner dashboard, and not while identities are hidden', () => {
    expect(healthAllowed({})).toBe(true);
    expect(healthAllowed({ kiosk: true })).toBe(true);
    for (const ctx of [{ guest: true }, { wall: true }, { mobile: true }, { counts: true }])
      expect(healthAllowed(ctx)).toBe(false);
  });

  test('values hide by default in a kiosk and follow the switch when it was set', () => {
    expect(valuesHidden({ hideValues: null }, {})).toBe(false);
    expect(valuesHidden({ hideValues: null }, { kiosk: true })).toBe(true);
    expect(valuesHidden({ hideValues: false }, { kiosk: true })).toBe(false);
    expect(valuesHidden({ hideValues: true }, {})).toBe(true);
    expect(maskText('4200', true)).toBe('-');
    expect(maskText('4200', false)).toBe('4200');
  });

  test('people who opted out are left out', () => {
    const s = parseHealthSettings({
      people: { 'person.b': { show: false }, 'person.a': { show: true } },
    });
    const list = [{ entity: 'person.a' }, { entity: 'person.b' }, { entity: 'person.c' }];
    expect(visiblePeople(list, s).map((p) => p.entity)).toEqual(['person.a', 'person.c']);
  });
});

describe('what counts as a health entity', () => {
  test.each([
    'sensor.voicus_iphone_health_steps',
    'sensor.x_heart_rate_2',
    'sensor.withings_weight',
    'sensor.oura_sleep_score',
    'sensor.garmin_resting_heart_rate',
    'sensor.x_blood_oxygen',
    'sensor.x_sleep_duration',
    'sensor.x_steps',
    'hae.voicu_step_count',
  ])('%s is', (id) => expect(isHealthEntity(id)).toBe(true));

  test.each([
    'sensor.kitchen_temperature',
    'sensor.garden_water',
    'sensor.car_distance',
    'sensor.x_battery_level',
    'sensor.x_activity',
    'light.kitchen_steps',
    'binary_sensor.x_heart_rate',
  ])('%s is not', (id) => expect(isHealthEntity(id)).toBe(false));

  test('the stand-in text has no digits', () => {
    expect(HIDDEN_VALUE).not.toMatch(/\d/);
  });
});

describe('settings are configuration only and are repaired on load', () => {
  test('defaults: values automatic, metric, glyphs on, nobody opted out', () => {
    expect(defaultHealthSettings()).toEqual({
      hideValues: null,
      units: 'metric',
      activityGlyphs: true,
      people: {},
      overrides: {},
    });
    expect(parseHealthSettings(undefined)).toEqual(defaultHealthSettings());
    expect(parseHealthSettings('nonsense')).toEqual(defaultHealthSettings());
  });

  test('goals are bounded, unknown metrics and bad ids dropped', () => {
    const s = parseHealthSettings({
      hideValues: true,
      units: 'imperial',
      activityGlyphs: false,
      people: {
        'person.a': {
          show: false,
          goals: { steps: 999_999, floors: -3, heart_rate: 50, nope: 4 },
          maxHr: 185.4,
        },
        'light.x': { show: false },
        'person.b': { goals: { steps: 'many' }, maxHr: 20 },
      },
      overrides: {
        'person.a': {
          weight: 'sensor.scale',
          steps: null,
          nope: 'sensor.x',
          hrv: 'BAD ID',
          sleep: 5,
        },
        'sensor.a': { weight: 'sensor.scale' },
      },
    });
    expect(s.hideValues).toBe(true);
    expect(s.units).toBe('imperial');
    expect(s.activityGlyphs).toBe(false);
    expect(Object.keys(s.people)).toEqual(['person.a', 'person.b']);
    expect(s.people['person.a']).toEqual({ show: false, goals: { steps: 100_000 }, maxHr: 185 });
    expect(s.people['person.b']).toEqual({ show: true, goals: {} });
    expect(s.overrides).toEqual({ 'person.a': { weight: 'sensor.scale', steps: null } });
    expect(prefsOf(s, 'person.zzz')).toEqual({ show: true, goals: {} });
    expect(parseOverrides([])).toEqual({});
  });

  test('a stored shape never has a place for a reading', () => {
    const keys = JSON.stringify(Object.keys(defaultHealthSettings()));
    expect(keys).toBe('["hideValues","units","activityGlyphs","people","overrides"]');
  });
});
