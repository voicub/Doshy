import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  MAX_ROWS,
  WEATHER_CONDITIONS,
  forecastTtlMs,
  forecastUnit,
  noForecastMessage,
  normaliseCondition,
  parseForecastQuery,
  parseForecastWire,
  shapeForecast,
  supportsForecast,
} from '@/features/weather/domain/weather-forecast.model';

test('the query accepts weather entities only and defaults to daily', () => {
  assert.deepEqual(parseForecastQuery('weather.home', null), {
    ok: true,
    entity: 'weather.home',
    type: 'daily',
  });
  assert.deepEqual(parseForecastQuery('weather.forecast_home_2', 'hourly'), {
    ok: true,
    entity: 'weather.forecast_home_2',
    type: 'hourly',
  });
  for (const bad of [
    null,
    '',
    'light.kitchen',
    'weather.',
    'weather.Home',
    'weather.a/b',
    'weather.a b',
    `weather.${'a'.repeat(65)}`,
    'weather.home?x=1',
    '../weather.home',
  ]) {
    assert.equal(parseForecastQuery(bad, 'daily').ok, false, String(bad));
  }
  assert.equal(parseForecastQuery('weather.home', 'weekly').ok, false);
});

test("a row keeps Home Assistant's numbers and turns everything missing, null or odd into null", () => {
  const rows = shapeForecast(
    {
      forecast: [
        {
          datetime: '2026-11-28T12:00:00+00:00',
          condition: 'partlycloudy',
          temperature: 7.5,
          templow: 2,
          precipitation: 0.4,
          precipitation_probability: 30,
          wind_speed: 12.2,
        },
        {
          datetime: '2026-11-29',
          temperature: null,
          templow: '3',
          precipitation: Number.NaN,
          precipitation_probability: undefined,
          wind_speed: Infinity,
          condition: 5,
        },
      ],
    },
    'daily',
  );
  assert.deepEqual(rows[0], {
    time: '2026-11-28T12:00:00+00:00',
    condition: 'partlycloudy',
    temperature: 7.5,
    templow: 2,
    precipitation: 0.4,
    precipitationProbability: 30,
    windSpeed: 12.2,
  });
  assert.deepEqual(rows[1], {
    time: '2026-11-29',
    condition: 'unknown',
    temperature: null,
    templow: null,
    precipitation: null,
    precipitationProbability: null,
    windSpeed: null,
  });
});

test('rows without a readable time, and non-rows, are dropped; junk input gives no rows', () => {
  const good = { datetime: '2026-11-28T12:00:00+00:00', temperature: 1 };
  const rows = shapeForecast(
    {
      forecast: [
        null,
        4,
        'x',
        [],
        {},
        { datetime: 5 },
        { datetime: 'tomorrow' },
        { datetime: '' },
        { datetime: `2026-11-28T12:00:00+00:00${'0'.repeat(60)}` },
        good,
      ],
    },
    'hourly',
  );
  assert.deepEqual(
    rows.map((r) => r.temperature),
    [1],
  );
  for (const junk of [null, undefined, 3, 'x', [], {}, { forecast: null }, { forecast: 'nope' }])
    assert.deepEqual(shapeForecast(junk, 'daily'), []);
});

test("the list is cut to the limit of its type and keeps Home Assistant's order", () => {
  const many = Array.from({ length: 100 }, (_, i) => ({
    datetime: new Date(Date.UTC(2026, 10, 28, i)).toISOString(),
    temperature: i,
  }));
  for (const type of ['hourly', 'daily', 'twice_daily'] as const) {
    const rows = shapeForecast({ forecast: many }, type);
    assert.equal(rows.length, MAX_ROWS[type]);
    assert.deepEqual(
      rows.map((r) => r.temperature),
      many.slice(0, MAX_ROWS[type]).map((r) => r.temperature),
    );
  }
  assert.equal(MAX_ROWS.hourly, 48);
  assert.equal(MAX_ROWS.daily, 10);
});

test('a probability outside 0..100 is clamped', () => {
  const [a, b] = shapeForecast(
    {
      forecast: [
        { datetime: '2026-11-28', precipitation_probability: 140 },
        { datetime: '2026-11-29', precipitation_probability: -5 },
      ],
    },
    'daily',
  );
  assert.equal(a?.precipitationProbability, 100);
  assert.equal(b?.precipitationProbability, 0);
});

test('every known condition word passes and anything else is unknown', () => {
  for (const c of WEATHER_CONDITIONS) assert.equal(normaliseCondition(c), c);
  assert.equal(normaliseCondition('Partlycloudy'), 'partlycloudy');
  for (const odd of ['sunny-ish', '', 'constructor', '__proto__', 3, null, undefined, {}])
    assert.equal(normaliseCondition(odd), 'unknown');
});

test("the unit is the entity's temperature unit, else °C", () => {
  assert.equal(forecastUnit({ temperature_unit: '°F' }), '°F');
  for (const odd of [
    undefined,
    null,
    {},
    { temperature_unit: '' },
    { temperature_unit: 5 },
    { temperature_unit: 'x'.repeat(40) },
  ])
    assert.equal(forecastUnit(odd), '°C');
});

test('a forecast type is refused only when the entity lists its features and leaves that one out', () => {
  assert.equal(supportsForecast({ supported_features: 1 }, 'daily'), true);
  assert.equal(supportsForecast({ supported_features: 1 }, 'hourly'), false);
  assert.equal(supportsForecast({ supported_features: 3 }, 'hourly'), true);
  assert.equal(supportsForecast({ supported_features: 4 }, 'twice_daily'), true);
  assert.equal(supportsForecast({ supported_features: 0 }, 'daily'), false);
  assert.equal(supportsForecast({}, 'hourly'), true, 'unknown features: ask Home Assistant');
  assert.equal(supportsForecast(null, 'hourly'), true);
});

test('hourly forecasts are kept for less time than the others', () => {
  assert.ok(forecastTtlMs('hourly') < forecastTtlMs('daily'));
  assert.equal(forecastTtlMs('daily'), forecastTtlMs('twice_daily'));
  assert.match(noForecastMessage('hourly'), /hourly forecast/);
});

test('the browser refuses a body that is not a forecast and re-checks the rows of one that is', () => {
  assert.throws(() => parseForecastWire({ error: 'x' }), /forecast/);
  assert.throws(() => parseForecastWire(null), /forecast/);
  const wire = parseForecastWire({
    forecast: [
      {
        time: '2026-11-28',
        condition: 'nope',
        temperature: '5',
        templow: 1,
        precipitation: null,
        precipitationProbability: 10,
        windSpeed: 3,
      },
      { condition: 'sunny' },
    ],
    unit: '',
    error: 'Nothing.',
  });
  assert.deepEqual(wire, {
    forecast: [
      {
        time: '2026-11-28',
        condition: 'unknown',
        temperature: null,
        templow: 1,
        precipitation: null,
        precipitationProbability: 10,
        windSpeed: 3,
      },
    ],
    unit: '°C',
    error: 'Nothing.',
  });
});
