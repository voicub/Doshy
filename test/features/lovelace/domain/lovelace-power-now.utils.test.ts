import { expect, test } from 'vitest';
import {
  DEFAULT_LEVELS,
  appendPoint,
  costPerHour,
  costText,
  gaugeFraction,
  gaugeMax,
  hexRgb,
  levelColor,
  levelsOf,
  maxSince,
  mergeSeed,
  parsePowerNowConfig,
  startOfDay,
  windowed,
} from '@/features/lovelace/domain/lovelace-power-now.utils';

test('config defaults', () => {
  const c = parsePowerNowConfig({});
  expect(c).toMatchObject({
    layout: 'number',
    unit: 'auto',
    minutes: 30,
    spark: 'area',
    showMax: true,
    smooth: true,
    invert: false,
    flows: {},
  });
  expect(c.levels).toEqual(DEFAULT_LEVELS);
  expect(c.gaugeMax).toBeUndefined();
  expect(c.decimals).toBeUndefined();
});

test('config: choices, ranges and flow entities', () => {
  const c = parsePowerNowConfig({
    layout: 'ring',
    unit: 'kW',
    minutes: 9999,
    sparkline: 'line',
    show_max: false,
    decimals: 9,
    gauge_max: -3,
    price: 0.3,
    currency: 'EUR',
    solar_entity: 'sensor.s',
    grid_entity: 'sensor.g',
    battery_entity: 'sensor.b',
    grid_invert: true,
    battery_invert: true,
    invert: true,
    price_entity: 'sensor.p',
  });
  expect(c).toMatchObject({
    layout: 'ring',
    unit: 'kW',
    minutes: 240,
    spark: 'line',
    showMax: false,
    decimals: 4,
    price: 0.3,
    currency: 'EUR',
    invertGrid: true,
    invertBattery: true,
    invert: true,
    priceEntity: 'sensor.p',
  });
  expect(c.gaugeMax).toBeUndefined();
  expect(c.flows).toEqual({ solar: 'sensor.s', grid: 'sensor.g', battery: 'sensor.b' });
  expect(parsePowerNowConfig({ minutes: 1 }).minutes).toBe(5);
  expect(parsePowerNowConfig({ layout: 'x', unit: 'MW', sparkline: 'bars' })).toMatchObject({
    layout: 'number',
    unit: 'auto',
    spark: 'area',
  });
});

test('levels: sorted, bad rows dropped, empty means the defaults', () => {
  expect(
    levelsOf([
      { above: 2000, color: '#f00' },
      { above: 0, color: '#0f0' },
      { above: 'x', color: '#00f' },
      { above: 5 },
      null,
    ]),
  ).toEqual([
    { above: 0, color: '#0f0' },
    { above: 2000, color: '#f00' },
  ]);
  expect(levelsOf([])).toEqual(DEFAULT_LEVELS);
  expect(levelsOf('nope')).toEqual(DEFAULT_LEVELS);
  expect(levelsOf(undefined)).toEqual(DEFAULT_LEVELS);
});

test('hexRgb reads #rgb and #rrggbb only', () => {
  expect(hexRgb('#fff')).toEqual([255, 255, 255]);
  expect(hexRgb('#34d399')).toEqual([52, 211, 153]);
  expect(hexRgb('red')).toBeNull();
  expect(hexRgb('rgb(1 2 3)')).toBeNull();
  expect(hexRgb('var(--x)')).toBeNull();
  expect(hexRgb('#12345')).toBeNull();
});

const L = [
  { above: 0, color: '#000000' },
  { above: 1000, color: '#ffffff' },
  { above: 3000, color: '#ff0000' },
];

test('levelColor steps: the colour of the last level reached', () => {
  expect(levelColor(-50, L, false)).toBe('#000000');
  expect(levelColor(999, L, false)).toBe('#000000');
  expect(levelColor(1000, L, false)).toBe('#ffffff');
  expect(levelColor(1e6, L, false)).toBe('#ff0000');
});

test('levelColor blend: halfway between two levels is halfway in colour', () => {
  expect(levelColor(500, L, true)).toBe('#808080');
  expect(levelColor(1000, L, true)).toBe('#ffffff');
  expect(levelColor(2000, L, true)).toBe('#ff8080');
  expect(levelColor(5000, L, true)).toBe('#ff0000');
});

test('levelColor: non hex colours keep the steps, bad numbers and no levels are safe', () => {
  const named = [
    { above: 0, color: 'green' },
    { above: 100, color: 'var(--x)' },
  ];
  expect(levelColor(50, named, true)).toBe('green');
  expect(levelColor(NaN, L, true)).toBe('#000000');
  expect(levelColor(1500, [], true)).toBe(levelColor(1500, DEFAULT_LEVELS, true));
  expect(levelColor(-10, [{ above: 100, color: '#123456' }], true)).toBe('#123456');
});

test('windowed keeps the last window, drops NaN, caps the count', () => {
  const pts = [
    { t: 0, v: 1 },
    { t: 50, v: 2 },
    { t: 100, v: NaN },
    { t: 150, v: 4 },
    { t: 400, v: 5 },
  ];
  expect(windowed(pts, 200, 160)).toEqual([
    { t: 50, v: 2 },
    { t: 150, v: 4 },
  ]);
  const many = Array.from({ length: 50 }, (_, i) => ({ t: i, v: i }));
  expect(windowed(many, 60, 100, 10)).toHaveLength(10);
  expect(windowed(many, 60, 100, 10)[9].v).toBe(49);
  expect(windowed([], 1, 1)).toEqual([]);
});

test('appendPoint adds readings, ignores repeats inside a second and time travel, never mutates', () => {
  const a = [{ t: 1000, v: 5 }];
  const b = appendPoint(a, { t: 5000, v: 6 });
  expect(b).toEqual([
    { t: 1000, v: 5 },
    { t: 5000, v: 6 },
  ]);
  expect(a).toHaveLength(1);
  expect(appendPoint(b, { t: 5500, v: 6 })).toHaveLength(2);
  expect(appendPoint(b, { t: 5500, v: 7 })).toHaveLength(3);
  expect(appendPoint(b, { t: 100, v: 9 })).toHaveLength(2);
  expect(appendPoint(b, { t: 9000, v: NaN })).toHaveLength(2);
  expect(appendPoint([], { t: 1, v: 1 })).toEqual([{ t: 1, v: 1 }]);
  expect(
    appendPoint(
      Array.from({ length: 5 }, (_, i) => ({ t: i * 5000, v: i })),
      { t: 99999, v: 1 },
      5,
    ),
  ).toHaveLength(5);
});

test('mergeSeed puts live readings after the seed only', () => {
  const seed = [
    { t: 10, v: 1 },
    { t: 20, v: 2 },
  ];
  const live = [
    { t: 15, v: 9 },
    { t: 25, v: 3 },
  ];
  expect(mergeSeed(seed, live)).toEqual([
    { t: 10, v: 1 },
    { t: 20, v: 2 },
    { t: 25, v: 3 },
  ]);
  expect(mergeSeed([], live)).toEqual(live);
  expect(mergeSeed(seed, [])).toEqual(seed);
});

test('maxSince finds the biggest value from a time on', () => {
  const pts = [
    { t: 1, v: 100 },
    { t: 5, v: 40 },
    { t: 6, v: 70 },
  ];
  expect(maxSince(pts, 0)).toEqual({ t: 1, v: 100 });
  expect(maxSince(pts, 2)).toEqual({ t: 6, v: 70 });
  expect(maxSince(pts, 99)).toBeNull();
  expect(maxSince([], 0)).toBeNull();
});

test('startOfDay is local midnight', () => {
  const t = new Date(2026, 5, 15, 17, 45, 12).getTime();
  expect(startOfDay(t)).toBe(new Date(2026, 5, 15, 0, 0, 0, 0).getTime());
});

test('gauge scale: configured wins, else a round number above the maximum with headroom', () => {
  expect(gaugeMax(7000, 100, 100)).toBe(7000);
  expect(gaugeMax(undefined, null, 0)).toBe(1000);
  expect(gaugeMax(undefined, 1400, 1400)).toBe(2000);
  expect(gaugeMax(undefined, 3200, 100)).toBe(4000);
  expect(gaugeMax(undefined, 500000, 0)).toBe(630000);
  expect(gaugeMax(0, 800, 800)).toBe(1000);
});

test('gauge fraction is clamped', () => {
  expect(gaugeFraction(500, 1000)).toBe(0.5);
  expect(gaugeFraction(-500, 1000)).toBe(0.5);
  expect(gaugeFraction(5000, 1000)).toBe(1);
  expect(gaugeFraction(5, 0)).toBe(0);
});

test('cost per hour and its text', () => {
  expect(costPerHour(2000, 0.3)).toBeCloseTo(0.6);
  expect(costPerHour(-500, 0.3)).toBe(0);
  expect(costPerHour(1000, null)).toBeNull();
  expect(costPerHour(1000, undefined)).toBeNull();
  expect(costPerHour(1000, NaN)).toBeNull();
  expect(costPerHour(NaN, 0.3)).toBeNull();
  expect(costText(0.4321, 'EUR')).toBe('0.43 EUR/h');
  expect(costText(0.0432, 'EUR')).toBe('0.043 EUR/h');
  expect(costText(1.234, 'EUR')).toBe('1.23 EUR/h');
  expect(costText(12.34)).toBe('12.3/h');
  expect(costText(0, '$')).toBe('0 $/h');
});
