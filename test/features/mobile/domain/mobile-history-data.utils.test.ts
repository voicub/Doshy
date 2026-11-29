import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  RANGES,
  attrsFor,
  createHistoryCache,
  describeSeries,
  historyStart,
  isRange,
  shapeHistory,
  shapeSeries,
  signed,
  valueHoursAgo,
  type History,
  type RangeId,
} from '@/features/mobile/domain/mobile-history-data.utils';
import { HOUR } from '@/features/live/domain/stats.utils';

const T0 = 1_000_000_000_000;
const hist = (n = 1): History => ({
  from: T0,
  to: T0 + HOUR,
  series: [{ id: `s${n}`, t: [T0], v: [n], binary: false }],
  missing: [],
});

test('ranges stay within what /api/ha/history allows and refresh no faster than a minute', () => {
  for (const r of Object.values(RANGES))
    assert.ok(r.hours >= 1 && r.hours <= 720 && r.refreshMs >= 60_000);
  assert.ok(isRange('7d') && !isRange('1y') && !isRange('constructor'));
});

test('shapeSeries: numbers stay, on/off words become 1/0 held to the end, modes are dropped', () => {
  const to = T0 + 10;
  assert.deepEqual(shapeSeries('a', { kind: 'num', t: [1, 2], v: [3, 4] }, to), {
    id: 'a',
    t: [1, 2],
    v: [3, 4],
    binary: false,
  });
  assert.equal(shapeSeries('a', { kind: 'num', t: [], v: [] }, to), null);
  const door = shapeSeries(
    'b',
    {
      kind: 'state',
      changes: [
        { t: T0, s: 'off' },
        { t: T0 + 4, s: 'unavailable' },
        { t: T0 + 6, s: 'on' },
      ],
    },
    to,
  );
  assert.deepEqual(door, { id: 'b', t: [T0, T0 + 6, to], v: [0, 1, 1], binary: true });
  assert.equal(
    shapeSeries(
      'c',
      {
        kind: 'state',
        changes: [
          { t: T0, s: 'heat' },
          { t: T0 + 1, s: 'cool' },
        ],
      },
      to,
    ),
    null,
  );
  assert.equal(
    shapeSeries('d', { kind: 'state', changes: [{ t: T0, s: 'constructor' }] }, to),
    null,
  );
  const numeric = shapeSeries(
    'e',
    {
      kind: 'state',
      changes: [
        { t: T0, s: '5' },
        { t: T0 + 2, s: '7' },
      ],
    },
    to,
  );
  assert.deepEqual(numeric?.v, [5, 7, 7]);
});

test('shapeHistory keeps the asked order and lists what cannot be drawn', () => {
  const h = shapeHistory(['x', 'y', 'z'], {
    from: 0,
    to: 10,
    series: { z: { kind: 'num', t: [1], v: [1] }, x: { kind: 'num', t: [2], v: [2] } },
  });
  assert.deepEqual(
    h.series.map((s) => s.id),
    ['x', 'z'],
  );
  assert.deepEqual(h.missing, ['y']);
});

test("historyStart says when Home Assistant's history is shorter than the range", () => {
  assert.equal(
    historyStart({
      from: 0,
      to: 100,
      series: [{ id: 'a', t: [10], v: [1], binary: false }],
      missing: [],
    }),
    null,
  );
  assert.equal(
    historyStart({
      from: 0,
      to: 100,
      series: [{ id: 'a', t: [60], v: [1], binary: false }],
      missing: [],
    }),
    60,
  );
  assert.equal(historyStart({ from: 0, to: 100, series: [], missing: ['a'] }), null);
});

test('cache: fresh answers are reused, one request is shared, a minute later it asks again', async () => {
  let now = 0;
  let calls = 0;
  const cache = createHistoryCache(
    async () => hist(++calls),
    () => now,
  );
  const [a, b] = await Promise.all([cache.get(['b', 'a'], '24h'), cache.get(['a', 'b'], '24h')]);
  assert.equal(calls, 1, 'same entities in another order share one request');
  assert.equal(a, b);
  now = 59_000;
  assert.equal(await cache.get(['a', 'b'], '24h'), a);
  assert.equal(calls, 1);
  now = 61_000;
  assert.notEqual(await cache.get(['a', 'b'], '24h'), a);
  assert.equal(calls, 2);
  await cache.get(['a', 'b'], '7d');
  assert.equal(calls, 3, 'another range is another request');
});

test('cache: the request is cancelled only when the last card waiting leaves, and failures are not remembered', async () => {
  let aborted = false;
  let fail = true;
  const cache = createHistoryCache(
    (_i, _r: RangeId, signal) =>
      new Promise<History>((resolve, reject) => {
        signal.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('aborted'));
        });
        if (!fail) resolve(hist());
      }),
    () => 0,
  );
  const one = new AbortController();
  const two = new AbortController();
  const p1 = cache.get(['a'], '1h', { signal: one.signal });
  const p2 = cache.get(['a'], '1h', { signal: two.signal });
  one.abort();
  await assert.rejects(p1, { name: 'AbortError' });
  assert.equal(aborted, false);
  two.abort();
  await assert.rejects(p2, { name: 'AbortError' });
  assert.equal(aborted, true);
  fail = false;
  assert.equal(cache.peek(['a'], '1h'), undefined);
  assert.equal((await cache.get(['a'], '1h')).series[0].id, 's1');
});

test("cache: a card that comes back right after the last one left gets a fresh request, not the cancelled one's error", async () => {
  let started = 0;
  const cache = createHistoryCache(
    (_i, _r: RangeId, signal) =>
      new Promise<History>((resolve, reject) => {
        const n = ++started;
        signal.addEventListener('abort', () =>
          setTimeout(() => reject(new Error('signal is aborted without reason')), 0),
        ); // the loader fails a moment after the abort, like fetch does
        if (n === 2) setTimeout(() => resolve(hist()), 5);
      }),
    () => 0,
  );
  const gone = new AbortController();
  const first = cache.get(['a'], '24h', { signal: gone.signal });
  gone.abort(); // the tab was switched away...
  const back = cache.get(['a'], '24h'); // ...and straight back (a remount)
  await assert.rejects(first, { name: 'AbortError' });
  assert.equal((await back).series[0].id, 's1');
  assert.equal(started, 2);
  assert.equal(
    cache.peek(['a'], '24h')?.series[0].id,
    's1',
    'the late failure of the cancelled request did not wipe the new answer',
  );
});

test('describeSeries and signed say it in words', () => {
  assert.equal(
    describeSeries('Kitchen', '°C', { v: [19, 20, 22], binary: false }),
    'Kitchen: 22°C now, lowest 19°C, highest 22°C, average 20.3°C, rising.',
  );
  assert.equal(
    describeSeries('Door', undefined, { v: [0, 1, 1, 0], binary: true }),
    'Door: off now, on 50% of the time.',
  );
  assert.equal(describeSeries('X', 'W', { v: [], binary: false }), 'X: no data.');
  assert.deepEqual(
    [signed(1.234), signed(-0.4), signed(0), signed(0.001)],
    ['+1.2', '-0.4', '0', '0'],
  );
});

test('valueHoursAgo finds the sample holding then, and nothing when the series starts later', () => {
  const s = { t: [T0, T0 + 10 * HOUR, T0 + 20 * HOUR], v: [1, 2, 3] };
  assert.equal(valueHoursAgo(s, T0 + 24 * HOUR, 24), 1);
  assert.equal(valueHoursAgo(s, T0 + 24 * HOUR, 12), 2);
  assert.equal(valueHoursAgo({ t: [T0 + 12 * HOUR], v: [5] }, T0 + 24 * HOUR, 24), undefined);
});

test('a thermostat is charted by the temperature it measures', () => {
  assert.deepEqual(attrsFor(['sensor.a', 'climate.b']), ['current_temperature']);
  assert.deepEqual(attrsFor(['sensor.a']), []);
  const h = shapeHistory(['climate.b'], {
    from: 0,
    to: 10,
    series: {
      'climate.b': { kind: 'state', changes: [{ t: 0, s: 'heat' }] },
      'climate.b|current_temperature': {
        kind: 'state',
        changes: [
          { t: 0, s: '20.5' },
          { t: 5, s: '21' },
        ],
      },
    },
  });
  assert.deepEqual(h.series[0].v, [20.5, 21, 21]);
});
