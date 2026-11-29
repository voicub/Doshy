import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  orbPalette,
  smoothPath,
  weekLayout,
  WEEK_DAYS,
} from '@/features/mobile/domain/mobile-forecast.utils';
import type { ForecastRow } from '@/features/weather/domain/weather-forecast.model';

const row = (i: number, hi: number | null, lo: number | null): ForecastRow => ({
  time: `2026-01-0${i + 1}`,
  condition: 'sunny',
  temperature: hi,
  templow: lo,
  precipitation: null,
  precipitationProbability: null,
  windSpeed: null,
});

test('a smooth path starts at the first point and ends at the last', () => {
  assert.equal(smoothPath([]), '');
  const d = smoothPath([
    { x: 0, y: 0 },
    { x: 10, y: 20 },
    { x: 20, y: 5 },
  ]);
  assert.ok(d.startsWith('M0 0C'));
  assert.ok(d.endsWith('20 5'));
});

test('the week keeps seven days, the highest high on top and the lowest low at the bottom', () => {
  const rows = Array.from({ length: 9 }, (_, i) => row(i, 10 + i, i));
  const w = weekLayout(rows, 700, 100, 0, 10);
  assert.equal(w.days.length, WEEK_DAYS);
  assert.equal(w.max, 16);
  assert.equal(w.min, 0);
  assert.equal(w.days[6].hi?.y, 10);
  assert.equal(w.days[0].lo?.y, 90);
  assert.equal(w.days[0].x, 50);
  assert.ok(w.hiArea.endsWith('Z'));
});

test('days without a reading have no dot and the curve skips them', () => {
  const w = weekLayout([row(0, 10, 2), row(1, null, null), row(2, 14, 6)], 300, 100);
  assert.equal(w.days[1].hi, null);
  assert.equal(w.days[1].lo, null);
  assert.equal(w.hiPath.match(/C/g)?.length, 1);
});

test('no rows and a flat week do not break the maths', () => {
  const none = weekLayout([], 300, 100);
  assert.equal(none.days.length, 0);
  assert.equal(none.hiPath, '');
  const flat = weekLayout([row(0, 5, 5), row(1, 5, 5)], 300, 100, 0, 10);
  assert.ok(flat.days.every((d) => Number.isFinite(d.hi?.y)));
});

test('every sky has an orb palette', () => {
  for (const m of ['clear', 'night', 'cloud', 'rain', 'snow', 'storm', 'fog', 'wind'] as const)
    assert.match(orbPalette(m).hi, /^#[0-9a-f]{6}$/);
});
