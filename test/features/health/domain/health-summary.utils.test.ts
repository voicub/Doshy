import { describe, expect, test } from 'vitest';
import { discoverHealth } from '@/features/health/domain/health-discovery.utils';
import {
  activityWord,
  dayStart,
  goalOf,
  summarise,
} from '@/features/health/domain/health-summary.utils';
import {
  asPercent,
  display,
  normUnit,
  parseNumber,
  toBase,
  unitFits,
} from '@/features/health/domain/health-units.utils';
import {
  formatAge,
  formatMinutes,
  formatNumber,
  formatPace,
  formatReading,
  formatShort,
} from '@/features/health/domain/health-format.utils';
import { NOW, appleHealth, ownerHouse, st, states } from '@test/features/health/health.fixture';

const house = () => ({
  ...states(
    st('person.v', 'home', { device_trackers: ['device_tracker.vp'] }),
    st('device_tracker.vp', 'home'),
  ),
  ...appleHealth('vp'),
});

const sum = (s = house(), goals = {}, opts = {}) =>
  summarise(discoverHealth(s).people[0], s, goals, { now: NOW, ...opts });

describe('summarise', () => {
  test('rings: progress against the phone goal, else the default, else the owner goal', () => {
    const r = sum().rings;
    const steps = r.find((x) => x.metric === 'steps');
    expect(steps).toMatchObject({ value: 5000, goal: 8000, goalSource: 'default', reached: false });
    expect(steps?.progress).toBeCloseTo(0.625);
    expect(r.find((x) => x.metric === 'active_energy')).toMatchObject({
      goal: 600,
      goalSource: 'phone',
    });
    expect(r.find((x) => x.metric === 'exercise')).toMatchObject({ goal: 45, goalSource: 'phone' });
    const own = sum(house(), { steps: 4000, active_energy: 100 }).rings;
    expect(own.find((x) => x.metric === 'steps')).toMatchObject({
      goal: 4000,
      goalSource: 'owner',
      reached: true,
      progress: 1,
    });
    expect(own.find((x) => x.metric === 'steps')?.ratio).toBeCloseTo(1.25);
    expect(own.find((x) => x.metric === 'active_energy')?.goalSource).toBe('owner');
  });

  test('values come in the base unit whatever Home Assistant reports', () => {
    const s = sum();
    expect(s.readings.distance?.value).toBe(3500); // 3.5 km
    expect(s.readings.distance?.shown).toMatchObject({ unit: 'km', digits: 2 });
    expect(sum(house(), {}, { system: 'imperial' }).readings.distance?.shown?.unit).toBe('mi');
    expect(sum(house(), {}, { system: 'imperial' }).readings.weight?.shown?.unit).toBe('lb');
  });

  test('sleep night adds the stages and keeps them apart', () => {
    const n = sum().sleep;
    expect(n).toMatchObject({
      asleepMin: 430,
      stages: { deep: 70, rem: 90, core: 240, awake: 30 },
    });
  });

  test('sleep total falls back to the stages added up', () => {
    const s = house();
    delete s['sensor.vp_sleep_duration'];
    expect(sum(s).sleep?.asleepMin).toBe(400);
  });

  test('freshness: the newest report of any sensor, and the stale flag', () => {
    expect(sum().freshness).toMatchObject({ ageMs: 4 * 60_000, stale: false });
    const old = house();
    for (const k of Object.keys(old))
      if (k.startsWith('sensor.'))
        old[k] = { ...old[k], last_changed: new Date(NOW - 8 * 3_600_000).toISOString() };
    expect(sum(old).freshness).toMatchObject({ stale: true });
    expect(sum(old).freshness.ageMs).toBe(8 * 3_600_000);
  });

  test('last_reported beats last_changed (a value that did not change is still a report)', () => {
    const s = house();
    s['sensor.vp_health_steps'] = {
      ...s['sensor.vp_health_steps'],
      last_changed: new Date(NOW - 5 * 3_600_000).toISOString(),
      last_reported: new Date(NOW - 60_000).toISOString(),
    };
    expect(sum(s).readings.steps?.ageMs).toBe(60_000);
  });

  test('a total from before local midnight is flagged as carried over', () => {
    const s = house();
    const yesterday = new Date(dayStart(NOW) - 3_600_000).toISOString();
    s['sensor.vp_health_steps'] = { ...s['sensor.vp_health_steps'], last_changed: yesterday };
    expect(sum(s).readings.steps?.carried).toBe(true);
    expect(sum(s).readings.heart_rate?.carried).toBe(false);
    expect(sum(s).rings.find((r) => r.metric === 'steps')?.carried).toBe(true);
  });

  test('unavailable sensors are counted, not read', () => {
    const d = ownerHouse();
    const p = discoverHealth(d).people.find((x) => x.person.entity === 'person.szilvia_deak');
    if (!p) throw new Error('missing');
    const s = summarise(p, d, {}, { now: NOW });
    expect(s.unavailable.sort()).toEqual(['distance', 'steps']);
    expect(s.readings.steps).toMatchObject({ available: false, value: null });
    expect(s.rings).toEqual([]);
    expect(s.live).toBe(1);
    expect(s.freshness.battery).toBe(40);
  });

  test('an unreadable number or a unit that does not fit is treated as silent', () => {
    const s = house();
    s['sensor.vp_heart_rate'] = st('sensor.vp_heart_rate', 'high', { unit_of_measurement: 'bpm' });
    s['sensor.vp_weight'] = st('sensor.vp_weight', '70', { unit_of_measurement: 'furlongs' });
    const r = sum(s).readings;
    expect(r.heart_rate?.available).toBe(false);
    expect(r.weight?.available).toBe(false);
  });

  test('blood oxygen reported as a fraction reads as a percentage', () => {
    const s = house();
    s['sensor.vp_blood_oxygen'] = st('sensor.vp_blood_oxygen', '0.97', {
      unit_of_measurement: '%',
    });
    expect(sum(s).readings.spo2?.value).toBeCloseTo(97);
  });

  test('goalOf has no goal for a metric without one', () => {
    expect(goalOf('heart_rate', {}, {})).toBeUndefined();
    expect(goalOf('steps', { steps: -5 }, {})).toMatchObject({ source: 'default' });
  });
});

describe('activity words', () => {
  test.each([
    ['Walking', 'walking'],
    ['Stationary', 'stationary'],
    ['Automotive', 'automotive'],
    ['Cycling', 'cycling'],
    ['in_vehicle', 'automotive'],
    ['on_bicycle', 'cycling'],
    ['still', 'stationary'],
    ['on_foot', 'walking'],
    ['Unknown', null],
    ['unavailable', null],
    ['flying', 'unknown'],
    [undefined, null],
  ])('%s is %s', (w, out) => expect(activityWord(w as string | undefined)).toBe(out));
});

describe('days', () => {
  test('dayStart cuts at local midnight, or at a given offset', () => {
    expect(dayStart(Date.parse('2026-12-21T13:00:00Z'), 0)).toBe(
      Date.parse('2026-12-21T00:00:00Z'),
    );
    expect(dayStart(Date.parse('2026-12-21T23:30:00Z'), 120)).toBe(
      Date.parse('2026-12-21T22:00:00Z'),
    );
    expect(dayStart(Date.parse('2026-12-21T01:00:00Z'), -300)).toBe(
      Date.parse('2026-12-20T05:00:00Z'),
    );
    const d = new Date(dayStart(NOW));
    expect([d.getHours(), d.getMinutes()]).toEqual([0, 0]);
  });
});

describe('units', () => {
  test('conversion into the base unit', () => {
    expect(toBase('m', 2, 'km')).toBe(2000);
    expect(toBase('m', 1, 'mi')).toBeCloseTo(1609.344);
    expect(toBase('kg', 150, 'lb')).toBeCloseTo(68.04, 1);
    expect(toBase('kcal', 1000, 'kJ')).toBeCloseTo(239, 0);
    expect(toBase('min', 2, 'h')).toBe(120);
    expect(toBase('min', 90, 's')).toBe(1.5);
    expect(toBase('c', 98.6, '°F')).toBeCloseTo(37, 1);
    expect(toBase('mgdl', 5.5, 'mmol/L')).toBeCloseTo(99.1, 1);
    expect(toBase('mps', 36, 'km/h')).toBe(10);
    expect(toBase('stepsPerMin', 2, 'steps/s')).toBe(120);
    expect(toBase('m', 2, 'parsecs')).toBeNull();
    expect(toBase('m', Number.NaN, 'm')).toBeNull();
  });

  test('which units a metric accepts', () => {
    expect(unitFits('bpm', 'bpm')).toBe(true);
    expect(unitFits('bpm', 'kg')).toBe(false);
    expect(unitFits('m', undefined)).toBe(true);
    expect(normUnit(' Beats/Min ')).toBe('beats/min');
  });

  test('numbers from state text', () => {
    expect(parseNumber('1234,5')).toBe(1234.5);
    expect(parseNumber('1 234.5')).toBe(1234.5);
    expect(parseNumber('abc')).toBeNull();
    expect(parseNumber('')).toBeNull();
    expect(asPercent(0.97)).toBeCloseTo(97);
    expect(asPercent(97)).toBe(97);
  });

  test('display: metric and imperial', () => {
    expect(display('m', 3500, 'metric')).toMatchObject({ unit: 'km', digits: 2 });
    expect(display('m', 800, 'metric')).toMatchObject({ unit: 'm', value: 800 });
    expect(display('m', 1609.344, 'imperial')).toMatchObject({ unit: 'mi', value: 1 });
    expect(display('c', 37, 'imperial').unit).toBe('°F');
    expect(display('ml', 1500, 'metric')).toMatchObject({ unit: 'L', value: 1.5 });
  });
});

describe('format', () => {
  test('minutes, short counts, pace and age', () => {
    expect(formatMinutes(432)).toBe('7 h 12 min');
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(480)).toBe('8 h');
    expect(formatShort(6200)).toMatch(/^6[.,]2k$/);
    expect(formatShort(320)).toBe('320');
    expect(formatNumber(5)).toBe('5');
    expect(formatPace(1.6667)).toBe('10:00 /km');
    expect(formatPace(0)).toBe('standing');
    expect(formatAge(30_000)).toBe('just now');
    expect(formatAge(4 * 60_000)).toBe('4 min ago');
    expect(formatAge(5 * 3_600_000)).toBe('5 h ago');
    expect(formatAge(3 * 86_400_000)).toBe('3 days ago');
    expect(formatAge(null)).toBe('no report yet');
  });

  test('a reading reads as text, a duration as hours and minutes, silence as a dash', () => {
    const s = sum();
    expect(formatReading(s.readings.sleep)).toEqual({ text: '7 h 10 min', unit: '' });
    expect(formatReading(s.readings.heart_rate)).toEqual({ text: '70', unit: 'bpm' });
    expect(formatReading(undefined)).toEqual({ text: '-', unit: '' });
    expect(formatReading(s.readings.heart_rate, true).unit).toBe('bpm');
  });
});
