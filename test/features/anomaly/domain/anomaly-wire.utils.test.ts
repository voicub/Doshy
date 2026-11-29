import { describe, expect, it } from 'vitest';
import { MAX_HOURS, parseAnomalyWire } from '@/features/anomaly/domain/anomaly-wire.utils';

const good = {
  from: 1000,
  to: 2000,
  days: 21,
  zone: 'Europe/Bucharest',
  series: { 'sensor.a': { h0: 10, v: [1, null, 3] } },
  seen: { 'sensor.a': 1500 },
};

describe('parseAnomalyWire', () => {
  it('reads a good answer as it is', () => {
    expect(parseAnomalyWire(good)).toEqual(good);
  });

  it('throws for a whole that is not a wire', () => {
    for (const raw of [
      null,
      'x',
      { ...good, series: null },
      { ...good, from: 'a' },
      { ...good, to: 1000 },
      { ...good, days: Number.NaN },
    ])
      expect(() => parseAnomalyWire(raw)).toThrow('not in the expected shape');
  });

  it('drops a sensor with a bad id or series and keeps the rest', () => {
    const out = parseAnomalyWire({
      ...good,
      series: {
        ...good.series,
        'not an id': { h0: 1, v: [1] },
        'sensor.empty': { h0: 1, v: [] },
        'sensor.huge': { h0: 1, v: new Array<number>(MAX_HOURS + 1).fill(1) },
        'sensor.nan': { h0: Number.NaN, v: [1] },
        'sensor.text': 'x',
      },
    });
    expect(Object.keys(out.series)).toEqual(['sensor.a']);
  });

  it('turns a reading that is not a number into a gap and rounds the first hour', () => {
    const out = parseAnomalyWire({
      ...good,
      series: { 'sensor.a': { h0: 10.4, v: [1, 'x', Infinity, 2] } },
    });
    expect(out.series['sensor.a']).toEqual({ h0: 10, v: [1, null, null, 2] });
  });

  it('clamps the days to 7 to 30 and rounds them', () => {
    expect(parseAnomalyWire({ ...good, days: 2 }).days).toBe(7);
    expect(parseAnomalyWire({ ...good, days: 90 }).days).toBe(30);
    expect(parseAnomalyWire({ ...good, days: 14.4 }).days).toBe(14);
  });

  it('has no zone unless it is text, and keeps only valid last heard times', () => {
    const out = parseAnomalyWire({
      ...good,
      zone: 3,
      seen: { 'sensor.a': 5, 'sensor.b': 'x', bad: 1 },
    });
    expect(out.zone).toBeNull();
    expect(out.seen).toEqual({ 'sensor.a': 5 });
    expect(parseAnomalyWire({ ...good, seen: 'x' }).seen).toEqual({});
  });
});
