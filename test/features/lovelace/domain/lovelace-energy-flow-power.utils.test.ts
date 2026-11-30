import { expect, test } from 'vitest';
import {
  entityWatts,
  latestChangeWatts,
  readPower,
  settle,
  wattsFromChange,
  type PowerSource,
} from '@/features/lovelace/domain/lovelace-energy-flow-power.utils';

const st = (state: string, unit?: string) => ({
  entity_id: 'sensor.x',
  state,
  attributes: unit === undefined ? {} : { unit_of_measurement: unit },
});
const table = (m: Record<string, number | null>) => (id: string) => (id in m ? m[id] : null);

test('entityWatts reads W, kW, MW, mW and a missing unit as watts', () => {
  expect(entityWatts(st('1500', 'W'))).toBe(1500);
  expect(entityWatts(st('1.5', 'kW'))).toBe(1500);
  expect(entityWatts(st('0.002', 'MW'))).toBe(2000);
  expect(entityWatts(st('500', 'mW'))).toBeCloseTo(0.5);
  expect(entityWatts(st('42'))).toBe(42);
  expect(entityWatts(st('-300', 'W'))).toBe(-300);
});

test('entityWatts is null for energy units, text, unavailable and no entity', () => {
  expect(entityWatts(st('12', 'kWh'))).toBeNull();
  expect(entityWatts(st('12', '%'))).toBeNull();
  expect(entityWatts(st('unavailable', 'W'))).toBeNull();
  expect(entityWatts(st('abc', 'W'))).toBeNull();
  expect(entityWatts(undefined)).toBeNull();
});

test('readPower sums signed entities and applies per entity and whole invert', () => {
  const get = table({ a: 1000, b: 500, c: -200 });
  expect(readPower({ refs: [{ entity: 'a' }, { entity: 'b' }] }, get)).toBe(1500);
  expect(readPower({ refs: [{ entity: 'a', invert: true }] }, get)).toBe(-1000);
  expect(readPower({ refs: [{ entity: 'a' }], invert: true }, get)).toBe(-1000);
  expect(readPower({ refs: [{ entity: 'c', invert: true }], invert: true }, get)).toBe(-200);
});

test('readPower skips unreadable entities and is null when none read', () => {
  const get = table({ a: 1000 });
  expect(readPower({ refs: [{ entity: 'a' }, { entity: 'gone' }] }, get)).toBe(1000);
  expect(readPower({ refs: [{ entity: 'gone' }] }, get)).toBeNull();
  expect(readPower({ refs: [] }, get)).toBeNull();
});

test('readPower subtracts the to entity from the from entity', () => {
  const src: PowerSource = { refs: [], from: 'imp', to: 'exp' };
  expect(readPower(src, table({ imp: 800, exp: 0 }))).toBe(800);
  expect(readPower(src, table({ imp: 0, exp: 1900 }))).toBe(-1900);
  expect(readPower(src, table({ exp: 300 }))).toBe(-300);
  expect(readPower({ ...src, invert: true }, table({ imp: 800, exp: 0 }))).toBe(-800);
  expect(readPower(src, table({}))).toBeNull();
});

test('readPower falls back to statistics only when no entity reads', () => {
  const stat = (ids: readonly string[]) => (ids[0] === 's1' ? 700 : ids[0] === 's2' ? 200 : null);
  expect(readPower({ refs: [{ entity: 'gone' }], stats: ['s1'] }, table({}), stat)).toBe(700);
  expect(readPower({ refs: [{ entity: 'a' }], stats: ['s1'] }, table({ a: 5 }), stat)).toBe(5);
  expect(readPower({ refs: [], stats: ['s1'], statsTo: ['s2'] }, table({}), stat)).toBe(500);
  expect(readPower({ refs: [], stats: ['none'] }, table({}), stat)).toBeNull();
  expect(readPower({ refs: [], stats: ['s1'] }, table({}))).toBeNull();
});

test('wattsFromChange turns an energy change over a bucket into watts', () => {
  const FIVE = 5 * 60_000;
  expect(wattsFromChange(0.1, 'kWh', FIVE)).toBeCloseTo(1200);
  expect(wattsFromChange(100, 'Wh', FIVE)).toBeCloseTo(1200);
  expect(wattsFromChange(0.0001, 'MWh', FIVE)).toBeCloseTo(1200);
  expect(wattsFromChange(0.1, '', FIVE)).toBeCloseTo(1200);
  expect(wattsFromChange(0.1, 'L', FIVE)).toBeNull();
  expect(wattsFromChange(NaN, 'kWh', FIVE)).toBeNull();
  expect(wattsFromChange(1, 'kWh', 0)).toBeNull();
  expect(wattsFromChange(-0.5, 'kWh', FIVE)).toBe(0);
});

test('latestChangeWatts uses the newest complete bucket and ignores stale data', () => {
  const FIVE = 5 * 60_000;
  const now = 10 * 3_600_000;
  const rows = [
    { t: now - 20 * 60_000, v: 0.05 },
    { t: now - 10 * 60_000, v: 0.1 },
    { t: now - 2 * 60_000, v: 0.001 },
  ];
  expect(latestChangeWatts(rows, 'kWh', FIVE, now)).toBeCloseTo(1200);
  expect(latestChangeWatts([], 'kWh', FIVE, now)).toBeNull();
  expect(latestChangeWatts([{ t: now - 5 * 3_600_000, v: 1 }], 'kWh', FIVE, now)).toBeNull();
  expect(
    latestChangeWatts([{ t: now - 5 * 3_600_000, v: 1 }], 'kWh', FIVE, now, 10 * 3_600_000),
  ).not.toBeNull();
});

test('settle zeroes readings under the idle threshold, either sign', () => {
  expect(settle(9, 10)).toBe(0);
  expect(settle(-9, 10)).toBe(0);
  expect(settle(10, 10)).toBe(10);
  expect(settle(-250, 10)).toBe(-250);
  expect(settle(3, 0)).toBe(3);
});
