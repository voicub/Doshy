import { expect, test } from 'vitest';
import {
  clockDigits,
  clockParts,
  dayPart,
  firstName,
  formatDate,
  greeting,
  handAngles,
  isValidZone,
  msToNextTick,
  shortTime,
  sunEvents,
  sunTimes,
  unwrapAngle,
  weatherIcon,
  wants12h,
} from '@/features/lovelace/domain/lovelace-misc-clock.utils';

const T = Date.parse('2026-03-05T22:30:15Z'); // Thursday

test('the clock reads the wall time of a zone', () => {
  expect(clockParts(T, 'UTC')).toMatchObject({
    year: 2026,
    month: 3,
    day: 5,
    hour: 22,
    minute: 30,
    second: 15,
    weekday: 4,
  });
  expect(clockParts(T, 'Asia/Tokyo')).toMatchObject({ day: 6, hour: 7, weekday: 5 });
  expect(clockParts(T, 'America/New_York').hour).toBe(17);
});

test('midnight is hour 0 and an unknown zone falls back to local', () => {
  expect(clockParts(Date.parse('2026-03-05T00:05:00Z'), 'UTC').hour).toBe(0);
  expect(isValidZone('Nowhere/Land')).toBe(false);
  expect(isValidZone('')).toBe(true);
  expect(isValidZone(undefined)).toBe(true);
  expect(() => clockParts(T, 'Nowhere/Land')).not.toThrow();
});

test('day parts follow the hour, wrapping around', () => {
  expect([0, 4, 5, 11, 12, 16, 17, 21, 22, 23].map(dayPart)).toEqual([
    'night',
    'night',
    'morning',
    'morning',
    'afternoon',
    'afternoon',
    'evening',
    'evening',
    'night',
    'night',
  ]);
  expect(dayPart(25)).toBe('night');
  expect(dayPart(-1)).toBe('night');
});

test('greeting adds the name and honours custom words', () => {
  expect(greeting(8, 'Anna')).toBe('Good morning, Anna');
  expect(greeting(14)).toBe('Good afternoon');
  expect(greeting(19, '  ')).toBe('Good evening');
  expect(greeting(8, 'Anna', { morning: 'Salut' })).toBe('Salut, Anna');
  expect(greeting(8, 'Anna', { morning: ' ' })).toBe('Good morning, Anna');
  expect(firstName('Anna Maria Smith')).toBe('Anna');
  expect(firstName(undefined)).toBe('');
});

test('digits in 24 and 12 hour form', () => {
  const p = clockParts(Date.parse('2026-03-05T07:05:09Z'), 'UTC');
  expect(clockDigits(p, false)).toEqual({ h: '07', m: '05', s: '09', suffix: '' });
  expect(clockDigits(p, true)).toEqual({ h: '7', m: '05', s: '09', suffix: 'AM' });
  expect(clockDigits(clockParts(Date.parse('2026-03-05T00:00:00Z'), 'UTC'), true)).toMatchObject({
    h: '12',
    suffix: 'AM',
  });
  expect(clockDigits(clockParts(Date.parse('2026-03-05T12:00:00Z'), 'UTC'), true)).toMatchObject({
    h: '12',
    suffix: 'PM',
  });
  expect(shortTime(T, 'UTC', true)).toBe('10:30 PM');
  expect(shortTime(T, 'UTC', false)).toBe('22:30');
});

test('12 hour choice', () => {
  expect(wants12h('12h')).toBe(true);
  expect(wants12h('24h')).toBe(false);
  expect(wants12h('auto', '12')).toBe(true);
  expect(wants12h('auto', '24')).toBe(false);
});

test('date patterns', () => {
  expect(formatDate(T, 'UTC', 'en-US', 'dddd, D MMMM')).toBe('Thursday, 5 March');
  expect(formatDate(T, 'UTC', 'en-US', 'ddd DD/MM/YYYY')).toBe('Thu 05/03/2026');
  expect(formatDate(T, 'UTC', 'en-US', 'M-D-YY MMM')).toBe('3-5-26 Mar');
  expect(formatDate(T, 'Asia/Tokyo', 'en-US', 'D')).toBe('6');
  expect(formatDate(T, 'UTC', 'ro-RO', 'MMMM')).toBe('martie');
  expect(formatDate(T, 'UTC', 'en-US', 'plain text')).toBe('plain text');
});

test('hand angles move smoothly', () => {
  expect(handAngles(clockParts(Date.parse('2026-03-05T03:30:30Z'), 'UTC'))).toEqual({
    hour: 105,
    minute: 183,
    second: 180,
  });
  expect(handAngles(clockParts(Date.parse('2026-03-05T12:00:00Z'), 'UTC'))).toEqual({
    hour: 0,
    minute: 0,
    second: 0,
  });
});

test('unwrapped angles never turn backwards', () => {
  expect(unwrapAngle(354, 0)).toBe(360);
  expect(unwrapAngle(360, 6)).toBe(366);
  expect(unwrapAngle(0, 354)).toBe(-6);
  expect(unwrapAngle(100, 100)).toBe(100);
  expect(unwrapAngle(725, 12)).toBe(732);
});

test('the next tick is on the boundary and never zero', () => {
  expect(msToNextTick(61_500, 1000)).toBe(500);
  expect(msToNextTick(60_000, 60_000)).toBe(60_000);
  expect(msToNextTick(90_000, 60_000)).toBe(30_000);
});

test('sun times and upcoming events', () => {
  const t = sunTimes({ next_rising: '2026-03-06T05:00:00Z', next_setting: '2026-03-05T17:00:00Z' });
  expect(sunEvents(t, Date.parse('2026-03-05T12:00:00Z')).map((e) => e.kind)).toEqual([
    'setting',
    'rising',
  ]);
  expect(sunEvents(t, Date.parse('2026-03-05T18:00:00Z')).map((e) => e.kind)).toEqual(['rising']);
  expect(sunTimes({ next_rising: 'bad' })).toEqual({ rising: undefined, setting: undefined });
  expect(sunTimes(undefined)).toEqual({ rising: undefined, setting: undefined });
});

test('weather icons', () => {
  expect(weatherIcon('rainy')).toBe('mdi:weather-rainy');
  expect(weatherIcon('???')).toBe('mdi:weather-partly-cloudy');
  expect(weatherIcon(undefined)).toBe('mdi:weather-partly-cloudy');
});
