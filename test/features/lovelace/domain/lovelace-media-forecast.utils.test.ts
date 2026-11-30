import { expect, test } from 'vitest';
import {
  curveLayout,
  dayLabel,
  forecastSupport,
  hourLabel,
  legacyForecast,
  normalizeForecast,
  windowFrom,
  type ForecastEntry,
} from '@/features/lovelace/domain/lovelace-media-forecast.utils';

const DAY = 86_400_000;
const T0 = Date.parse('2026-03-02T12:00:00Z');
const entry = (i: number, over: Partial<ForecastEntry> = {}): ForecastEntry => ({
  t: T0 + i * DAY,
  high: 20 - i,
  low: 10 - i,
  condition: 'sunny',
  precip: null,
  pop: null,
  daytime: null,
  ...over,
});
const raw = (i: number) => ({
  datetime: new Date(T0 + i * DAY).toISOString(),
  temperature: 20 - i,
  templow: 10 - i,
  condition: 'sunny',
});

test('forecast rows are read, invalid ones dropped, the rest sorted by time', () => {
  const list = normalizeForecast([
    raw(2),
    raw(0),
    { datetime: 'nope', temperature: 5 },
    { datetime: raw(1).datetime },
    null,
    'x',
    raw(1),
  ]);
  expect(list.map((e) => e.high)).toEqual([20, 19, 18]);
  expect(list[0]).toMatchObject({
    low: 10,
    condition: 'sunny',
    precip: null,
    pop: null,
    daytime: null,
  });
});

test('optional fields keep their numbers', () => {
  const [e] = normalizeForecast([
    {
      datetime: raw(0).datetime,
      temperature: '12.5',
      precipitation: 2.4,
      precipitation_probability: 70,
      is_daytime: false,
    },
  ]);
  expect(e).toMatchObject({ high: 12.5, precip: 2.4, pop: 70, daytime: false, low: null });
});

test('anything that is not a list gives an empty forecast', () => {
  for (const v of [undefined, null, 'x', 5, {}]) expect(normalizeForecast(v)).toEqual([]);
});

test('the supported features say which forecast types exist', () => {
  const st = (supported_features: unknown) => ({
    entity_id: 'weather.x',
    state: 'sunny',
    attributes: { supported_features },
  });
  expect(forecastSupport(st(3))).toEqual({ daily: true, hourly: true, twice_daily: false });
  expect(forecastSupport(st(4))).toEqual({ daily: false, hourly: false, twice_daily: true });
  expect(forecastSupport(st(0))).toEqual({ daily: false, hourly: false, twice_daily: false });
  expect(forecastSupport(st(undefined))).toEqual({ daily: true, hourly: true, twice_daily: true });
  expect(forecastSupport(undefined).daily).toBe(true);
});

test('the legacy attribute is read like an answer', () => {
  expect(
    legacyForecast({
      entity_id: 'weather.x',
      state: 'sunny',
      attributes: { forecast: [raw(0), raw(1)] },
    }),
  ).toHaveLength(2);
  expect(legacyForecast({ entity_id: 'weather.x', state: 'sunny', attributes: {} })).toEqual([]);
  expect(legacyForecast(undefined)).toEqual([]);
});

test('the window starts at the entry that covers now and has at most count entries', () => {
  const list = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => entry(i));
  expect(windowFrom(list, T0 + DAY * 2 + 3600_000, 3, 'daily').map((e) => e.high)).toEqual([
    18, 17, 16,
  ]);
  expect(windowFrom(list, T0, 20, 'daily')).toHaveLength(8);
  expect(windowFrom(list, T0 + DAY * 99, 3, 'daily')).toEqual([]);
  expect(windowFrom(list, T0, 0, 'daily')).toEqual([]);
  expect(windowFrom([], T0, 3, 'daily')).toEqual([]);
});

test('an hourly window drops the hours that are over but keeps this one', () => {
  const hours = Array.from({ length: 30 }, (_, i) => ({ ...entry(0), t: T0 + i * 3_600_000 }));
  const w = windowFrom(hours, T0 + 3 * 3_600_000 + 1000, 24, 'hourly');
  expect(w[0].t).toBe(T0 + 3 * 3_600_000);
  expect(w).toHaveLength(24);
});

test('day labels say Today, then the weekday; twice daily adds night', () => {
  const now = Date.parse('2026-03-02T09:00:00Z');
  expect(dayLabel(entry(0), now, 'en')).toBe('Today');
  expect(dayLabel(entry(1), now, 'en')).toBe('Tue');
  expect(dayLabel(entry(1, { daytime: false }), now, 'en')).toBe('Tue night');
  expect(dayLabel(entry(1), now, 'not-a-locale-@@')).toBeTruthy();
});

test('hour labels follow the clock style', () => {
  const t = Date.UTC(2026, 2, 2, 14, 0);
  expect(hourLabel(t, 'en-US', true)).toMatch(/PM/);
  expect(hourLabel(t, 'en-US', false)).not.toMatch(/PM/);
});

test('the curve has one column per entry, equal width, the highs above the lows', () => {
  const list = [0, 1, 2, 3].map((i) => entry(i));
  const l = curveLayout(list, { width: 400, height: 100 });
  expect(l.cols).toHaveLength(4);
  expect(l.cols.map((c) => c.x)).toEqual([50, 150, 250, 350]);
  expect(l.ranged).toBe(true);
  for (const c of l.cols) expect(c.yHigh).toBeLessThan(c.yLow ?? 0);
  expect(l.cols[0].yHigh).toBeLessThan(l.cols[3].yHigh);
  expect(l.high.startsWith('M')).toBe(true);
  expect(l.low.startsWith('M')).toBe(true);
  expect(l.band.endsWith('Z')).toBe(true);
  expect(l.area).toBe('');
});

test('every point stays inside the plot', () => {
  const list = [30, -12, 5, 18].map((v, i) => entry(i, { high: v, low: v - 6 }));
  const l = curveLayout(list, { width: 300, height: 120, padTop: 20, padBottom: 10 });
  for (const c of l.cols) {
    expect(c.yHigh).toBeGreaterThanOrEqual(20 - 0.001);
    expect(c.yLow ?? 0).toBeLessThanOrEqual(110 + 0.001);
  }
});

test('without lows there is a single line with an area and no band', () => {
  const l = curveLayout(
    [0, 1, 2].map((i) => entry(i, { low: null })),
    { width: 300, height: 100 },
  );
  expect(l.ranged).toBe(false);
  expect(l.low).toBe('');
  expect(l.band).toBe('');
  expect(l.area).not.toBe('');
});

test('a long list is wider than the card so it scrolls', () => {
  const l = curveLayout(
    Array.from({ length: 24 }, (_, i) => entry(i)),
    { width: 300, height: 100, minCol: 52 },
  );
  expect(l.colWidth).toBe(52);
  expect(l.width).toBe(52 * 24);
});

test('one entry and no entries do not break the curve', () => {
  const one = curveLayout([entry(0)], { width: 100, height: 80 });
  expect(one.cols).toHaveLength(1);
  expect(one.high).toContain('h0.01');
  const none = curveLayout([], { width: 100, height: 80 });
  expect(none.cols).toEqual([]);
  expect(none.high).toBe('');
  expect(none.width).toBe(0);
});

test('equal temperatures draw a flat line', () => {
  const l = curveLayout(
    [0, 1, 2].map((i) => entry(i, { high: 15, low: 15 })),
    { width: 300, height: 100 },
  );
  expect(new Set(l.cols.map((c) => c.yHigh)).size).toBe(1);
});

test('the frost line shows only when zero is inside the range', () => {
  expect(
    curveLayout([entry(0, { high: 5, low: -5 }), entry(1, { high: 4, low: -6 })], {
      width: 200,
      height: 100,
    }).zeroY,
  ).not.toBeNull();
  expect(
    curveLayout([entry(0, { high: 15, low: 5 }), entry(1, { high: 14, low: 6 })], {
      width: 200,
      height: 100,
    }).zeroY,
  ).toBeNull();
});

test('precipitation bars scale by chance, else by the heaviest amount, and fit the reserved room', () => {
  const list = [
    entry(0, { pop: 100 }),
    entry(1, { pop: 50 }),
    entry(2, { pop: 0 }),
    entry(3, { pop: null, precip: 4 }),
    entry(4, { pop: null, precip: 2 }),
  ];
  const l = curveLayout(list, { width: 500, height: 100, barMax: 12 });
  expect(l.cols.map((c) => c.barH)).toEqual([12, 6, 0, 12, 6]);
  expect(curveLayout(list, { width: 500, height: 100 }).cols.every((c) => c.barH === 0)).toBe(true);
});
