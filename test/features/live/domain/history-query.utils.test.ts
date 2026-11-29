import { describe, expect, it } from 'vitest';
import { parseHistoryQuery } from '@/features/live/domain/history-query.utils';

const parse = (query: string) => parseHistoryQuery(new URLSearchParams(query));
const fail = (error: string) => ({ ok: false, error });

describe('parseHistoryQuery', () => {
  it('defaults to 24 hours, 240 points and no attrs', () => {
    expect(parse('entities=sensor.a')).toEqual({
      ok: true,
      entities: ['sensor.a'],
      attrs: [],
      hours: 24,
      points: 240,
    });
  });

  it('reads every parameter and drops duplicate ids', () => {
    expect(
      parse(
        'entities=sensor.a,light.b,sensor.a&attrs=brightness,color_temp,brightness&hours=720&points=500',
      ),
    ).toEqual({
      ok: true,
      entities: ['sensor.a', 'light.b'],
      attrs: ['brightness', 'color_temp'],
      hours: 720,
      points: 500,
    });
  });

  it('accepts the smallest hours and points', () => {
    expect(parse('entities=sensor.a&hours=1&points=20')).toMatchObject({ hours: 1, points: 20 });
  });

  it('requires entities', () => {
    expect(parse('')).toEqual(fail('entities is required'));
    expect(parse('entities=,,')).toEqual(fail('entities is required'));
  });

  it('allows at most 24 entities', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `sensor.s${i}`).join(',');
    expect(parse(`entities=${ids(24)}`).ok).toBe(true);
    expect(parse(`entities=${ids(25)}`)).toEqual(fail('at most 24 entities'));
    expect(parse(`entities=${ids(24)},sensor.s0`).ok).toBe(true);
  });

  it.each(['Sensor.a', 'sensor', 'sensor.a.b', 'sensor.a b', '../x.y'])(
    'rejects the entity id %s',
    (id) => {
      expect(parse(`entities=sensor.ok,${id}`)).toEqual(fail('invalid entity id'));
    },
  );

  it('rejects an attribute name that is not lowercase words', () => {
    expect(parse('entities=light.a&attrs=Brightness')).toEqual(fail('invalid attrs'));
    expect(parse('entities=light.a&attrs=a.b')).toEqual(fail('invalid attrs'));
  });

  it('allows at most 6 attrs', () => {
    expect(parse('entities=light.a&attrs=a,b,c,d,e,f').ok).toBe(true);
    expect(parse('entities=light.a&attrs=a,b,c,d,e,f,g')).toEqual(fail('invalid attrs'));
  });

  it.each(['0', '721', 'abc', '1.5', '-3', ''])('rejects hours=%s', (hours) => {
    expect(parse(`entities=sensor.a&hours=${hours}`)).toEqual(fail('hours must be 1..720'));
  });

  it.each(['19', '501', 'NaN', 'x', '-20', '20.5'])('rejects points=%s', (points) => {
    expect(parse(`entities=sensor.a&points=${points}`)).toEqual(fail('points must be 20..500'));
  });

  it('reports the entities problem before the numbers', () => {
    expect(parse('hours=0&points=1')).toEqual(fail('entities is required'));
    expect(parse('entities=sensor.a&hours=0&points=1')).toEqual(fail('hours must be 1..720'));
  });
});
