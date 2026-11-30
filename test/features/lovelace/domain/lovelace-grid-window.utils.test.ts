import { expect, test } from 'vitest';
import {
  MAX_PAST_MS,
  MAX_SPAN_MS,
  MIN_SPAN_MS,
  PERIOD_MS,
  clockText,
  defaultRange,
  panRange,
  rangeText,
  sameRange,
  segmentTip,
  windowOf,
  zoomRange,
} from '@/features/lovelace/domain/lovelace-grid-window.utils';

const NOW = new Date(2026, 10, 30, 12).getTime();
const MIN = 60_000;
const HOUR = 3_600_000;
const seg = (start: number, end: number, state: string) => ({ start, end, state });

test('the default window follows the clock for the period', () => {
  const r = defaultRange('day');
  expect(r).toEqual({ span: 24 * HOUR, end: null });
  expect(windowOf(r, NOW)).toEqual({ from: NOW - 24 * HOUR, to: NOW });
  expect(windowOf({ span: HOUR, end: NOW - 5 * HOUR }, NOW)).toEqual({
    from: NOW - 6 * HOUR,
    to: NOW - 5 * HOUR,
  });
  expect(PERIOD_MS.week).toBe(7 * 24 * HOUR);
  expect(sameRange(r, defaultRange('day'))).toBe(true);
  expect(sameRange(r, defaultRange('hour'))).toBe(false);
});

test('dragging right moves back in time and keeps the span', () => {
  const r = panRange(defaultRange('day'), 0.25, NOW);
  expect(r.span).toBe(24 * HOUR);
  expect(r.end).toBe(NOW - 6 * HOUR);
  const back = panRange(r, -0.25, NOW);
  expect(back.end).toBeNull();
});

test('panning forward never passes now, an end within a second of now follows the clock', () => {
  expect(panRange({ span: HOUR, end: NOW - 10 * MIN }, -5, NOW).end).toBeNull();
  expect(panRange({ span: HOUR, end: NOW - 1000 }, 0, NOW).end).toBeNull();
  expect(panRange({ span: HOUR, end: NOW - 3000 }, 0, NOW).end).toBe(NOW - 3000);
});

test('panning back stops MAX_PAST_MS ago', () => {
  const r = panRange({ span: HOUR, end: NOW - MAX_PAST_MS + HOUR }, 50, NOW);
  expect(r.end).toBe(NOW - MAX_PAST_MS + HOUR);
});

test('zooming keeps the instant under the anchor in place', () => {
  const start = { span: 24 * HOUR, end: NOW - 24 * HOUR };
  const win = windowOf(start, NOW);
  const anchorAt = win.from + 0.25 * (win.to - win.from);
  const z = zoomRange(start, 0.5, 0.25, NOW);
  expect(z.span).toBe(12 * HOUR);
  const zw = windowOf(z, NOW);
  expect(zw.from + 0.25 * (zw.to - zw.from)).toBeCloseTo(anchorAt, 0);
});

test('zoom is clamped between five minutes and a month, and zooming out near now ends at now', () => {
  expect(zoomRange({ span: 10 * MIN, end: null }, 0.01, 0.5, NOW).span).toBe(MIN_SPAN_MS);
  expect(zoomRange({ span: 20 * 24 * HOUR, end: null }, 100, 0.5, NOW).span).toBe(MAX_SPAN_MS);
  const out = zoomRange({ span: HOUR, end: null }, 2, 1, NOW);
  expect(out).toEqual({ span: 2 * HOUR, end: null });
  expect(zoomRange({ span: HOUR, end: null }, 2, -3, NOW).span).toBe(2 * HOUR);
});

test('clockText and segmentTip', () => {
  const t = new Date(2026, 10, 30, 9, 5).getTime();
  expect(clockText(t, false, 'en-US')).toBe('09:05');
  expect(clockText(t, true, 'en-US')).toBe('Mon, Nov 30 09:05');
  const s = seg(
    new Date(2026, 10, 30, 9, 5).getTime(),
    new Date(2026, 10, 30, 10, 20).getTime(),
    'Open',
  );
  expect(segmentTip(s, 'Open', NOW, 24 * HOUR, 'en-US')).toBe('Open\n09:05 to 10:20\n1h 15m');
  expect(segmentTip({ ...s, end: NOW }, 'Open', NOW, 24 * HOUR, 'en-US')).toContain('to now');
  expect(segmentTip(s, 'Open', NOW, 7 * 24 * HOUR, 'en-US')).toContain(
    'Mon, Nov 30 09:05 to Mon, Nov 30 10:20',
  );
  const across = seg(
    new Date(2026, 10, 29, 23, 0).getTime(),
    new Date(2026, 10, 30, 1, 0).getTime(),
    'On',
  );
  expect(segmentTip(across, 'On', NOW, 24 * HOUR, 'en-US')).toContain(
    'Sun, Nov 29 23:00 to Mon, Nov 30 01:00',
  );
  expect(segmentTip(across, 'On', NOW, 24 * HOUR, 'en-US').endsWith('2h 00m')).toBe(true);
});

test('rangeText names the period while following, the times when moved', () => {
  const r = defaultRange('day');
  expect(rangeText(r, windowOf(r, NOW), 'day', 'en-US')).toBe('Last 24 hours');
  const zoomed = { span: 2 * HOUR, end: null };
  expect(rangeText(zoomed, windowOf(zoomed, NOW), 'day', 'en-US')).toBe('10:00 to now');
  const back = { span: 2 * HOUR, end: NOW - 3 * HOUR };
  expect(rangeText(back, windowOf(back, NOW), 'day', 'en-US')).toBe('07:00 to 09:00');
  const week = { span: 7 * 24 * HOUR, end: NOW - HOUR };
  expect(rangeText(week, windowOf(week, NOW), 'day', 'en-US')).toContain('Mon, Nov 23');
});
