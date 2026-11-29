import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  hourlyMeans,
  parseAnomalyQuery,
  shapeSeries,
  seenOf,
} from '@/features/anomaly/domain/anomaly-history.utils';
import { HOUR_MS, parseAnomalyWire } from '@/features/anomaly/domain/anomaly-wire.utils';

const row = (minute: number, state: string) => ({
  entity_id: 'sensor.temp',
  state,
  last_changed: new Date(minute * 60_000).toISOString(),
});
test('history time weights readings, preserves gaps and resets unavailable segments', () => {
  assert.deepEqual(
    hourlyMeans(
      [row(0, '10'), row(15, '30'), row(60, 'unavailable'), row(90, '20')],
      0,
      2,
      3 * HOUR_MS,
    ),
    [25, 20, 20],
  );
  assert.deepEqual(hourlyMeans([row(90, '20')], 0, 2, 3 * HOUR_MS), [null, 20, 20]);
  assert.deepEqual(
    shapeSeries(
      [[[row(0, '10')], [{ ...row(0, '900'), entity_id: 'sensor.unwanted' }]]],
      ['sensor.temp'],
      0,
      1,
      2 * HOUR_MS,
    ),
    { 'sensor.temp': { h0: 0, v: [10, 10] } },
  );
});
test('history validates bounds and numeric wire data', () => {
  assert.equal(parseAnomalyQuery(new URLSearchParams('entities=switch.pump')).ok, false);
  assert.equal(parseAnomalyQuery(new URLSearchParams('entities=sensor.temp&days=31')).ok, false);
  assert.equal(parseAnomalyQuery(new URLSearchParams('entities=sensor.temp&days=21')).ok, true);
  assert.throws(() => parseAnomalyWire({ from: 2, to: 1, series: {}, days: 21 }));
  assert.deepEqual(
    seenOf(
      [
        {
          entity_id: 'sensor.temp',
          last_reported: new Date(2000).toISOString(),
          last_updated: new Date(1000).toISOString(),
        },
      ],
      ['sensor.temp'],
    ),
    { 'sensor.temp': 2000 },
  );
});
