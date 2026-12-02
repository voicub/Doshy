import { describe, expect, it } from 'vitest';
import {
  MAX_SERIES_ENTITIES,
  MAX_SERIES_POINTS,
  MAX_STATE_CHANGES,
  SERIES_ENTITY,
  SERIES_KEY,
  parseSeriesBundle,
} from '@/features/time-machine/domain/series.model';

const num = (o: Record<string, unknown> = {}) => ({
  kind: 'numeric',
  unit: 'W',
  source: 'statistics',
  stepMs: 3_600_000,
  t: [1, 2],
  v: [3, 4],
  lo: [2, 3],
  hi: [4, 5],
  gaps: [[5, 9]],
  ...o,
});
const word = (o: Record<string, unknown> = {}) => ({
  kind: 'state',
  t: [1, 2],
  s: ['on', 'off'],
  source: 'history',
  ...o,
});
const bundle = (series: Record<string, unknown>) => parseSeriesBundle({ from: 1, to: 9, series });

describe('SERIES_KEY and SERIES_ENTITY', () => {
  it('take an entity id or entity|attribute', () => {
    expect(['sensor.a', 'climate.c|hvac_action'].every((k) => SERIES_KEY.test(k))).toBe(true);
    expect(['sensor', 'a.b|', 'a.b|c|d', 'A.b', 'a.b c'].some((k) => SERIES_KEY.test(k))).toBe(
      false,
    );
    expect(SERIES_ENTITY.test('sensor.a')).toBe(true);
    expect(SERIES_ENTITY.test('sensor.a|x')).toBe(false);
  });
});

describe('parseSeriesBundle', () => {
  it('reads a good bundle', () => {
    expect(bundle({ 'sensor.a': num(), 'light.b': word() })).toEqual({
      from: 1,
      to: 9,
      series: {
        'sensor.a': {
          kind: 'numeric',
          unit: 'W',
          source: 'statistics',
          stepMs: 3_600_000,
          t: [1, 2],
          v: [3, 4],
          lo: [2, 3],
          hi: [4, 5],
          gaps: [[5, 9]],
        },
        'light.b': { kind: 'state', t: [1, 2], s: ['on', 'off'], source: 'history' },
      },
    });
  });

  it('throws when the whole is not in shape', () => {
    for (const bad of [
      null,
      [],
      { from: 1, to: 2 },
      { from: 'x', to: 2, series: {} },
      { from: 1, to: NaN, series: {} },
      { from: 1, to: 2, series: [] },
    ])
      expect(() => parseSeriesBundle(bad)).toThrow(
        'The history answer was not in the expected shape',
      );
  });

  it('drops a series with a bad key, a bad kind or that is not an object', () => {
    const out = bundle({
      'Bad Key': num(),
      'sensor.a': { kind: 'weird' },
      'sensor.b': 4,
      'sensor.c': num(),
    });
    expect(Object.keys(out.series)).toEqual(['sensor.c']);
  });

  it.each([
    ['arrays of different lengths', num({ v: [1] })],
    ['a non-finite number', num({ lo: [1, Infinity] })],
    ['a missing array', num({ hi: undefined })],
    ['a step below 1', num({ stepMs: 0 })],
    ['a missing step', num({ stepMs: undefined })],
    [
      'too many buckets',
      num({
        t: Array(MAX_SERIES_POINTS + 1).fill(1),
        v: Array(MAX_SERIES_POINTS + 1).fill(1),
        lo: Array(MAX_SERIES_POINTS + 1).fill(1),
        hi: Array(MAX_SERIES_POINTS + 1).fill(1),
      }),
    ],
  ])('drops a numeric series with %s', (_n, one) => {
    expect(bundle({ 'sensor.a': one, 'sensor.b': num() }).series).not.toHaveProperty('sensor.a');
    expect(bundle({ 'sensor.a': one, 'sensor.b': num() }).series).toHaveProperty('sensor.b');
  });

  it('defaults an unknown source to history, drops a long unit, keeps good gaps only, at most 200', () => {
    const out = bundle({
      'sensor.a': num({
        source: 'magic',
        unit: 'x'.repeat(30),
        gaps: [[1, 2], [3, 3], [5, 4], ['a', 2], 'x', [6]],
      }),
      'sensor.b': num({ gaps: Array.from({ length: 300 }, (_, i) => [i, i + 1]) }),
    });
    expect(out.series['sensor.a']).toMatchObject({
      source: 'history',
      unit: undefined,
      gaps: [[1, 2]],
    });
    expect(out.series['sensor.b']).toHaveProperty('gaps.length', 200);
    expect(bundle({ 'sensor.a': num({ gaps: undefined }) }).series['sensor.a']).toMatchObject({
      gaps: [],
    });
  });

  it.each([
    ['a length mismatch', word({ s: ['on'] })],
    ['a word over 80 characters', word({ s: ['on', 'x'.repeat(81)] })],
    ['a non-string word', word({ s: ['on', 4] })],
    ['missing words', word({ s: undefined })],
    [
      'too many changes',
      word({ t: Array(MAX_STATE_CHANGES + 1).fill(1), s: Array(MAX_STATE_CHANGES + 1).fill('a') }),
    ],
  ])('drops a state series with %s', (_n, one) => {
    expect(bundle({ 'light.a': one }).series).toEqual({});
  });

  it('keeps at most 40 series', () => {
    const many = Object.fromEntries(
      Array.from({ length: MAX_SERIES_ENTITIES + 5 }, (_, i) => [`sensor.s${i}`, num()]),
    );
    expect(Object.keys(bundle(many).series)).toHaveLength(MAX_SERIES_ENTITIES);
  });
});
