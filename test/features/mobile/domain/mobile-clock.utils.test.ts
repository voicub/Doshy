import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  CLOCK_ZONE_CHOICES,
  cleanClockZone,
  clockParts,
  clockZoneLabel,
  dayWord,
} from '@/features/mobile/domain/mobile-clock.utils';

// 2026-11-28 23:34:56 UTC
const AT = Date.UTC(2026, 10, 28, 23, 34, 56);

test('every zone on the list is one the platform knows, so the clock can never throw', () => {
  for (const c of CLOCK_ZONE_CHOICES.filter((z) => z.value))
    assert.doesNotThrow(() => clockParts(AT, { zone: c.value }), c.value);
});

test('a zone off the list is ignored, so a hand-edited dashboard cannot reach Intl with it', () => {
  assert.equal(cleanClockZone('Mars/Olympus'), '');
  assert.equal(cleanClockZone(42), '');
  assert.equal(cleanClockZone('Asia/Tokyo'), 'Asia/Tokyo');
  assert.equal(
    clockParts(AT, { zone: 'Mars/Olympus', hours: '24', locale: 'en-GB' }).hour,
    clockParts(AT, { hours: '24', locale: 'en-GB' }).hour,
  );
});

test("the time in another zone is that zone's wall clock, with seconds and 24 hour hours", () => {
  const t = clockParts(AT, { zone: 'Asia/Tokyo', hours: '24', locale: 'en-GB' });
  assert.deepEqual([t.hour, t.minute, t.second, t.period], ['08', '34', '56', '']);
  const n = clockParts(AT, { zone: 'America/New_York', hours: '24', locale: 'en-GB' });
  assert.deepEqual([n.hour, n.minute], ['18', '34']);
});

test('12 hour time has no leading zero and an AM or PM', () => {
  const t = clockParts(AT, { zone: 'Asia/Tokyo', hours: '12', locale: 'en-US' });
  assert.deepEqual([t.hour, t.period], ['8', 'AM']);
  const n = clockParts(AT, { zone: 'America/New_York', hours: '12', locale: 'en-US' });
  assert.deepEqual([n.hour, n.period], ['6', 'PM']);
});

test('midnight is 00 in 24 hour time and 12 AM in 12 hour time', () => {
  const midnight = Date.UTC(2026, 10, 28, 0, 5, 0);
  assert.equal(
    clockParts(midnight, { zone: 'Europe/London', hours: '24', locale: 'en-GB' }).hour,
    '00',
  );
  const t = clockParts(midnight, { zone: 'Europe/London', hours: '12', locale: 'en-US' });
  assert.deepEqual([t.hour, t.period], ['12', 'AM']);
});

test("the day key is the date in that zone, so 'Tomorrow' is computed per zone", () => {
  const tokyo = clockParts(AT, { zone: 'Asia/Tokyo' });
  const ny = clockParts(AT, { zone: 'America/New_York' });
  assert.equal(tokyo.day, '2026-11-29');
  assert.equal(ny.day, '2026-11-28');
  assert.equal(dayWord(tokyo.day, ny.day), 'Tomorrow');
  assert.equal(dayWord(ny.day, tokyo.day), 'Yesterday');
  assert.equal(dayWord(ny.day, ny.day), 'Today');
});

test('a zone has a plain city label, and none for no zone', () => {
  assert.equal(clockZoneLabel('America/New_York'), 'New York');
  assert.equal(clockZoneLabel(''), '');
});
