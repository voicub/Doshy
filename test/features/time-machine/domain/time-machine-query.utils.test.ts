import { describe, expect, it } from 'vitest';
import {
  parseEventsQuery,
  parseSeriesQuery,
} from '@/features/time-machine/domain/time-machine-query.utils';

const NOW = Date.UTC(2026, 5, 10, 12);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const sp = (o: Record<string, string>) => new URLSearchParams(o);
const base = {
  entities: 'sensor.a,climate.c|hvac_action',
  from: String(NOW - DAY),
  to: String(NOW),
};

describe('parseSeriesQuery', () => {
  it('accepts ids and attribute keys, with the default 240 points', () => {
    expect(parseSeriesQuery(sp(base), NOW)).toEqual({
      ok: true,
      entities: ['sensor.a', 'climate.c|hvac_action'],
      from: NOW - DAY,
      to: NOW,
      points: 240,
    });
  });

  it('removes repeated keys', () => {
    const q = parseSeriesQuery(sp({ ...base, entities: 'sensor.a,sensor.a' }), NOW);
    expect(q).toMatchObject({ ok: true, entities: ['sensor.a'] });
  });

  it('accepts the points limits', () => {
    expect(parseSeriesQuery(sp({ ...base, points: '20' }), NOW)).toMatchObject({ points: 20 });
    expect(parseSeriesQuery(sp({ ...base, points: '720' }), NOW)).toMatchObject({ points: 720 });
  });

  it.each([
    ['no entities', { entities: '' }, 'entities is required'],
    [
      'too many entities',
      { entities: Array.from({ length: 41 }, (_, i) => `sensor.s${i}`).join(',') },
      'at most 40 entities',
    ],
    ['an invalid key', { entities: 'Sensor A' }, 'invalid entity key'],
    ['a key with two attributes', { entities: 'sensor.a|b|c' }, 'invalid entity key'],
    ['no from', { from: '' }, 'from and to must be whole milliseconds'],
    ['a fractional to', { to: '1.5' }, 'from and to must be whole milliseconds'],
    ['a text from', { from: 'yesterday' }, 'from and to must be whole milliseconds'],
    ['to before from', { to: String(NOW - 2 * DAY) }, 'to must be after from'],
    ['to equal from', { to: String(NOW - DAY) }, 'to must be after from'],
    [
      'a window over 400 days',
      { from: String(NOW - 401 * DAY) },
      'the window may be at most 400 days',
    ],
    ['too few points', { points: '19' }, 'points must be a whole number from 20 to 720'],
    ['too many points', { points: '721' }, 'points must be a whole number from 20 to 720'],
    ['fractional points', { points: '30.5' }, 'points must be a whole number from 20 to 720'],
  ])('refuses %s', (_name, change, error) => {
    expect(parseSeriesQuery(sp({ ...base, ...change }), NOW)).toEqual({ ok: false, error });
  });

  it('accepts 400 days exactly', () => {
    expect(parseSeriesQuery(sp({ ...base, from: String(NOW - 400 * DAY) }), NOW)).toMatchObject({
      ok: true,
    });
  });

  it('keeps a to up to an hour ahead and clamps a later one to now', () => {
    expect(parseSeriesQuery(sp({ ...base, to: String(NOW + HOUR) }), NOW)).toMatchObject({
      to: NOW + HOUR,
    });
    expect(parseSeriesQuery(sp({ ...base, to: String(NOW + HOUR + 1) }), NOW)).toMatchObject({
      to: NOW,
    });
  });

  it('refuses a window that lies wholly in the future', () => {
    const q = parseSeriesQuery(
      sp({ ...base, from: String(NOW + 2 * HOUR), to: String(NOW + 3 * HOUR) }),
      NOW,
    );
    expect(q).toEqual({ ok: false, error: 'to must be after from' });
  });

  it('reads the clock when no now is given', () => {
    const now = Date.now();
    const q = parseSeriesQuery(
      sp({ entities: 'sensor.a', from: String(now - HOUR), to: String(now + 5 * DAY) }),
    );
    expect(q.ok && Math.abs(q.to - now) < 5000).toBe(true);
  });
});

describe('parseEventsQuery', () => {
  const ev = { entities: 'light.a,binary_sensor.door', from: String(NOW - DAY), to: String(NOW) };

  it('accepts entity ids', () => {
    expect(parseEventsQuery(sp(ev), NOW)).toEqual({
      ok: true,
      entities: ['light.a', 'binary_sensor.door'],
      from: NOW - DAY,
      to: NOW,
    });
  });

  it.each([
    ['no entities', { entities: '' }, 'entities is required'],
    [
      'too many entities',
      { entities: Array.from({ length: 41 }, (_, i) => `light.l${i}`).join(',') },
      'at most 40 entities',
    ],
    ['an attribute key', { entities: 'light.a|brightness' }, 'invalid entity id'],
    ['a bad window', { from: 'x' }, 'from and to must be whole milliseconds'],
    ['to before from', { to: String(NOW - 2 * DAY) }, 'to must be after from'],
    [
      'a window over 31 days',
      { from: String(NOW - 32 * DAY) },
      'the window may be at most 31 days',
    ],
  ])('refuses %s', (_name, change, error) => {
    expect(parseEventsQuery(sp({ ...ev, ...change }), NOW)).toEqual({ ok: false, error });
  });

  it('clamps a to more than an hour ahead to now', () => {
    expect(parseEventsQuery(sp({ ...ev, to: String(NOW + DAY) }), NOW)).toMatchObject({ to: NOW });
  });
});
