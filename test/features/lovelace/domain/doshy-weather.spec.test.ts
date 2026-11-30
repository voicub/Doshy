import { expect, test } from 'vitest';
import { WEATHER_SPEC } from '@/features/lovelace/domain/doshy-weather.spec';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

test('a good config has no problems', () => {
  expect(
    validateConfig(WEATHER_SPEC, {
      type: 'custom:doshy-weather',
      ...{
        entity: 'weather.home',
        layout: 'forecast',
        days: 5,
        elements: { curve_high: { width: 3 } },
      },
    }),
  ).toEqual([]);
});

test('a bad value is one plain sentence that names the key', () => {
  const problems = validateConfig(WEATHER_SPEC, {
    type: 'custom:doshy-weather',
    ...{ entity: 'weather.home', days: 'many' },
  });
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('days');
});

test('an unknown element is refused with the list of known ones', () => {
  const problems = validateConfig(WEATHER_SPEC, {
    type: 'custom:doshy-weather',
    elements: { nope: { color: 'red' } },
  });
  expect(problems.join(' ')).toContain('Unknown element "nope"');
  expect(problems.join(' ')).toContain('card');
});

test('element ids are unique and every element offers some style', () => {
  const ids = WEATHER_SPEC.elements.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toContain('card');
  for (const e of WEATHER_SPEC.elements) expect(e.groups.length, e.id).toBeGreaterThan(0);
});

test('the stub config names the card', () => {
  expect(stubConfig(WEATHER_SPEC, undefined)).toMatchObject({ type: 'custom:doshy-weather' });
});
