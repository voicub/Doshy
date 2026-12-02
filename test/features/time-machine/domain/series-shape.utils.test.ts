import { describe, expect, it } from 'vitest';
import {
  bucketSpans,
  historyPaths,
  readHistory,
  shapeSeries,
  type EntityRows,
  type HistoryRow,
  type Span,
} from '@/features/time-machine/domain/series-shape.utils';
import type { NumericSeries, StateSeries } from '@/features/time-machine/domain/series.model';

const F = Date.UTC(2026, 0, 1);
const MIN = 60_000;
const HOUR = 3_600_000;
const row = (t: number, state: string, attrs: Record<string, unknown> | null = null) => ({
  t,
  s: state,
  attrs,
});
const rowsOf = (...r: HistoryRow[]): EntityRows => ({ rows: r });
const numeric = (s: unknown) => s as NumericSeries;
const span = (a: number, b: number, mean: number, lo = mean, hi = mean): Span => ({
  a,
  b,
  mean,
  lo,
  hi,
});

describe('bucketSpans', () => {
  it('averages a step function by time and keeps the lowest and highest reading', () => {
    // 4 one-minute buckets; 10 until 90 s, then 20
    const b = bucketSpans(
      [span(F, F + 90_000, 10), span(F + 90_000, F + 4 * MIN, 20)],
      F,
      F + 4 * MIN,
      4,
    );
    expect(b.stepMs).toBe(MIN);
    expect(b.t).toEqual([F + 30_000, F + 90_000, F + 150_000, F + 210_000]);
    expect(b.v).toEqual([10, 15, 20, 20]);
    expect(b.lo).toEqual([10, 10, 20, 20]);
    expect(b.hi).toEqual([10, 20, 20, 20]);
  });

  it('leaves a bucket nobody covers out', () => {
    const b = bucketSpans(
      [span(F, F + MIN, 1), span(F + 3 * MIN, F + 4 * MIN, 2)],
      F,
      F + 4 * MIN,
      4,
    );
    expect(b.t).toEqual([F + 30_000, F + 210_000]);
    expect(b.v).toEqual([1, 2]);
  });

  it('weights by the covered time when a span covers a bucket only in part', () => {
    const b = bucketSpans([span(F + 15_000, F + 60_000, 8)], F, F + 2 * MIN, 2);
    expect(b.v).toEqual([8]);
  });

  it('takes the statistics lowest and highest of an hour', () => {
    const b = bucketSpans([span(F, F + HOUR, 5, 3, 9)], F, F + 2 * HOUR, 2);
    expect([b.v[0], b.lo[0], b.hi[0]]).toEqual([5, 3, 9]);
  });

  it('makes 5 minute buckets of 20 hours in 240 and 1 hour buckets of 10 days in 240', () => {
    const day = 24 * HOUR;
    expect(bucketSpans([span(F, F + 20 * HOUR, 1)], F, F + 20 * HOUR, 240).stepMs).toBe(5 * MIN);
    const ten = bucketSpans([span(F, F + 10 * day, 1)], F, F + 10 * day, 240);
    expect(ten.stepMs).toBe(HOUR);
    expect(ten.t).toHaveLength(240);
    expect(ten.t[0]).toBe(F + 30 * MIN);
  });
});

describe('shapeSeries numbers', () => {
  it('is a step function: a row holds until the next, the last until the end', () => {
    const s = numeric(
      shapeSeries(
        'sensor.t',
        rowsOf(row(F, '10'), row(F + 90_000, '20')),
        undefined,
        F,
        F + 4 * MIN,
        4,
      ),
    );
    expect(s).toMatchObject({
      kind: 'numeric',
      source: 'history',
      stepMs: MIN,
      v: [10, 15, 20, 20],
      gaps: [],
    });
  });

  it('turns unavailable and unknown rows into gaps', () => {
    const s = numeric(
      shapeSeries(
        'sensor.t',
        rowsOf(
          row(F, '10'),
          row(F + MIN, 'unavailable'),
          row(F + 2 * MIN, '20'),
          row(F + 3 * MIN, 'unknown'),
        ),
        undefined,
        F,
        F + 4 * MIN,
        4,
      ),
    );
    expect(s.t).toEqual([F + 30_000, F + 150_000]);
    expect(s.gaps).toEqual([
      [F + MIN, F + 2 * MIN],
      [F + 3 * MIN, F + 4 * MIN],
    ]);
  });

  it('has a gap before the first record', () => {
    const s = numeric(
      shapeSeries('sensor.t', rowsOf(row(F + 2 * MIN, '5')), undefined, F, F + 4 * MIN, 4),
    );
    expect(s.gaps).toEqual([[F, F + 2 * MIN]]);
    expect(s.v).toEqual([5, 5]);
  });

  it('is a numeric series that is all gap when every row is unavailable', () => {
    const s = numeric(
      shapeSeries('sensor.t', rowsOf(row(F, 'unavailable')), undefined, F, F + 4 * MIN, 4),
    );
    expect(s.t).toEqual([]);
    expect(s.gaps).toEqual([[F, F + 4 * MIN]]);
  });

  it('shows nothing for an entity with no rows and no statistics', () => {
    expect(shapeSeries('sensor.t', undefined, undefined, F, F + HOUR, 20)).toBeUndefined();
  });

  it('takes the unit from the history attributes', () => {
    const data = { rows: [row(F, '1')], unit: 'W' };
    expect(
      numeric(shapeSeries('sensor.p', data, { spans: [], unit: 'kW' }, F, F + HOUR, 20)).unit,
    ).toBe('W');
  });

  it('takes the unit from the statistics metadata when history has none', () => {
    const s = numeric(
      shapeSeries('sensor.p', rowsOf(row(F, '1')), { spans: [], unit: 'kW' }, F, F + HOUR, 20),
    );
    expect(s.unit).toBe('kW');
    expect(
      numeric(shapeSeries('sensor.p', rowsOf(row(F, '1')), undefined, F, F + HOUR, 20)).unit,
    ).toBeUndefined();
  });
});

describe('shapeSeries statistics', () => {
  const stats = { spans: [span(F, F + HOUR, 5, 3, 7), span(F + HOUR, F + 2 * HOUR, 6, 6, 6)] };

  it('uses statistics before the first history row and says so (mixed)', () => {
    const s = numeric(
      shapeSeries('sensor.t', rowsOf(row(F + 2 * HOUR, '10')), stats, F, F + 4 * HOUR, 4),
    );
    expect(s.source).toBe('mixed');
    expect(s.v).toEqual([5, 6, 10, 10]);
    expect(s.lo[0]).toBe(3);
    expect(s.hi[0]).toBe(7);
    expect(s.gaps).toEqual([]);
  });

  it('ignores statistics for the time history covers', () => {
    const s = numeric(shapeSeries('sensor.t', rowsOf(row(F, '10')), stats, F, F + 2 * HOUR, 2));
    expect(s.source).toBe('history');
    expect(s.v).toEqual([10, 10]);
  });

  it('cuts a statistics span at the first history row', () => {
    const s = numeric(
      shapeSeries('sensor.t', rowsOf(row(F + 90 * MIN, '10')), stats, F, F + 2 * HOUR, 4),
    );
    // 30 minute buckets: hour of 5, then 6 until 90 min, then 10
    expect(s.v).toEqual([5, 5, 6, 10]);
    expect(s.source).toBe('mixed');
  });

  it('is statistics only when there is no history, with a gap after the last hour', () => {
    const s = numeric(
      shapeSeries('sensor.t', undefined, { spans: [stats.spans[0]] }, F, F + 4 * HOUR, 4),
    );
    expect(s.source).toBe('statistics');
    expect(s.v).toEqual([5]);
    expect(s.gaps).toEqual([[F + HOUR, F + 4 * HOUR]]);
  });

  it('does not report a hole of two buckets or less between records', () => {
    const s = numeric(
      shapeSeries(
        'sensor.t',
        undefined,
        { spans: [span(F, F + HOUR, 1), span(F + 3 * HOUR, F + 4 * HOUR, 2)] },
        F,
        F + 4 * HOUR,
        4,
      ),
    );
    expect(s.gaps).toEqual([]);
    expect(s.t).toHaveLength(2);
  });
});

describe('shapeSeries words', () => {
  const state = (s: unknown) => s as StateSeries;

  it('collapses consecutive duplicates and keeps unavailable as a word', () => {
    const s = state(
      shapeSeries(
        'light.a',
        rowsOf(
          row(F, 'on'),
          row(F + 1, 'on'),
          row(F + 2, 'off'),
          row(F + 3, 'unavailable'),
          row(F + 4, 'off'),
        ),
        undefined,
        F,
        F + HOUR,
        240,
      ),
    );
    expect(s).toEqual({
      kind: 'state',
      t: [F, F + 2, F + 3, F + 4],
      s: ['on', 'off', 'unavailable', 'off'],
      source: 'history',
    });
  });

  it('keeps the newest 1500 changes', () => {
    const rows = Array.from({ length: 1600 }, (_, i) => row(F + i, i % 2 ? 'on' : 'off'));
    const s = state(shapeSeries('light.a', rowsOf(...rows), undefined, F, F + HOUR, 240));
    expect(s.t).toHaveLength(1500);
    expect(s.t[1499]).toBe(F + 1599);
    expect(s.t[0]).toBe(F + 100);
  });

  it('cuts a long word to 80 characters', () => {
    const s = state(
      shapeSeries('media_player.m', rowsOf(row(F, 'x'.repeat(200))), undefined, F, F + HOUR, 240),
    );
    expect(s.s[0]).toHaveLength(80);
  });

  it('decides per key: an attribute of numbers is numeric, a word attribute is a state series', () => {
    const data = rowsOf(
      row(F, 'on', { brightness: 100, hvac_action: 'heating' }),
      row(F + 2 * MIN, 'on', { brightness: 200, hvac_action: 'idle' }),
      row(F + 3 * MIN, 'off', {}),
    );
    const b = numeric(shapeSeries('light.a|brightness', data, undefined, F, F + 4 * MIN, 4));
    expect(b.kind).toBe('numeric');
    expect(b.v).toEqual([100, 100, 200]);
    expect(b.gaps).toEqual([[F + 3 * MIN, F + 4 * MIN]]);
    expect(b.unit).toBeUndefined();
    const h = state(shapeSeries('light.a|hvac_action', data, undefined, F, F + 4 * MIN, 4));
    expect(h.s).toEqual(['heating', 'idle', 'unknown']);
  });

  it('writes an attribute list as JSON', () => {
    const s = state(
      shapeSeries(
        'light.a|rgb_color',
        rowsOf(row(F, 'on', { rgb_color: [1, 2, 3] })),
        undefined,
        F,
        F + HOUR,
        20,
      ),
    );
    expect(s.s).toEqual(['[1,2,3]']);
  });
});

describe('readHistory', () => {
  const stamp = (t: number) => new Date(t).toISOString();
  const wanted = new Set(['sensor.a', 'sensor.b']);

  it('reads rows per wanted entity with the unit, clamps to from, drops rows from the end on and ignores other entities', () => {
    const answer = [
      [
        {
          entity_id: 'sensor.a',
          state: '1',
          last_updated: stamp(F - HOUR),
          attributes: { unit_of_measurement: 'W' },
        },
        { state: '2', last_updated: stamp(F + MIN), attributes: { unit_of_measurement: 'W' } },
        { state: '3', last_updated: stamp(F + HOUR) },
      ],
      [{ entity_id: 'sensor.zzz', state: '1', last_updated: stamp(F) }],
      [{ entity_id: 'sensor.b', state: '9', last_changed: stamp(F + 5) }],
    ];
    const out = readHistory([answer], wanted, F, F + HOUR);
    expect([...out.keys()]).toEqual(['sensor.a', 'sensor.b']);
    expect(out.get('sensor.a')).toEqual({
      unit: 'W',
      rows: [
        { t: F, s: '1', attrs: { unit_of_measurement: 'W' } },
        { t: F + MIN, s: '2', attrs: { unit_of_measurement: 'W' } },
      ],
    });
    expect(out.get('sensor.b')?.rows[0]).toEqual({ t: F + 5, s: '9', attrs: null });
  });

  it('skips malformed answers and rows', () => {
    const out = readHistory(
      [null, [null, [], 'x', [{ entity_id: 'sensor.a', state: 4 }, { state: 'x' }]]],
      wanted,
      F,
      F + HOUR,
    );
    expect(out.size).toBe(0);
  });
});

describe('historyPaths', () => {
  it('asks attributes only for the entities that need them, the rest minimal, in two queries', () => {
    const paths = historyPaths(
      ['climate.c', 'sensor.a', 'sensor.b'],
      new Set(['climate.c']),
      F,
      F + HOUR,
    );
    expect(paths).toHaveLength(2);
    expect(paths[0]).toBe(
      `history/period/${new Date(F).toISOString()}?filter_entity_id=climate.c&end_time=${encodeURIComponent(new Date(F + HOUR).toISOString())}&significant_changes_only=0`,
    );
    expect(paths[1]).toContain(
      'filter_entity_id=sensor.a,sensor.b&minimal_response&no_attributes&end_time=',
    );
  });

  it('asks one query when all share the kind', () => {
    expect(historyPaths(['sensor.a'], new Set(), F, F + HOUR)).toHaveLength(1);
    expect(historyPaths(['sensor.a'], new Set(['sensor.a']), F, F + HOUR)[0]).not.toContain(
      'minimal_response',
    );
  });
});
