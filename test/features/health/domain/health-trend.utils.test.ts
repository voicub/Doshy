import { describe, expect, test } from 'vitest';
import { METRIC_BY_ID } from '@/features/health/domain/health-metrics.constants';
import { nightsOf, sleepSessions, stageOf } from '@/features/health/domain/health-sleep.utils';
import {
  dailyBuckets,
  dailyMode,
  drift,
  goalStreak,
  heartZones,
  toLine,
  windowStats,
  type NumericLike,
} from '@/features/health/domain/health-trend.utils';

const DAY = 86_400_000;
const H = 3_600_000;
const MIN = 60_000;
const D0 = Date.parse('2026-12-15T00:00:00Z'); // a Tuesday, midnight UTC
const NOW = D0 + 6 * DAY + 15 * H; // the 21st at 15:00
const opts = (days: number) => ({ days, now: NOW, tzMin: 0 });

/** One reading at 10:00 and one at 20:00 for each given daily peak (a total that grows during the day). */
function totals(peaks: (number | null)[]): NumericLike {
  const t: number[] = [];
  const v: number[] = [];
  peaks.forEach((p, i) => {
    if (p === null) return;
    t.push(D0 + i * DAY + 10 * H, D0 + i * DAY + 14 * H);
    v.push(p / 2, p);
  });
  return { t, v, lo: v, hi: v, stepMs: H };
}

describe('daily buckets', () => {
  test('cumulative: the day total is the largest reading; a day without data is empty, never zero', () => {
    const b = dailyBuckets(totals([100, 200, null, 400, 500, 600, 700]), 'max', opts(7));
    expect(b.map((x) => x.value)).toEqual([100, 200, null, 400, 500, 600, 700]);
    expect(b[6].start).toBe(D0 + 6 * DAY);
    expect(b[2]).toMatchObject({ value: null, n: 0 });
  });

  test('instant: the mean with the lowest and highest reading of the day', () => {
    const s: NumericLike = {
      t: [D0 + H, D0 + 2 * H],
      v: [60, 80],
      lo: [55, 75],
      hi: [65, 95],
      stepMs: H,
    };
    const b = dailyBuckets(s, 'mean', opts(7))[0];
    expect(b).toMatchObject({ value: 70, lo: 55, hi: 95, n: 2 });
  });

  test('duration: the value held at noon (last night sleep holds all day)', () => {
    const s: NumericLike = {
      t: [D0 + 8 * H, D0 + 11 * H + 50 * MIN, D0 + DAY + 13 * H],
      v: [300, 420, 450],
      stepMs: 5 * MIN,
    };
    const b = dailyBuckets(s, 'noon', opts(7));
    expect(b[0].value).toBe(420);
    expect(b[1].value).toBe(450);
    expect(b[2].value).toBeNull();
  });

  test('modes follow the metric kind and an undefined series gives empty days', () => {
    expect(dailyMode(METRIC_BY_ID.steps)).toBe('max');
    expect(dailyMode(METRIC_BY_ID.sleep)).toBe('noon');
    expect(dailyMode(METRIC_BY_ID.heart_rate)).toBe('mean');
    expect(dailyBuckets(undefined, 'max', opts(3)).every((b) => b.value === null)).toBe(true);
  });
});

describe('statistics', () => {
  const b = dailyBuckets(totals([100, 200, null, 400, 500, 600, 700]), 'max', opts(7));

  test('7 day window: mean, min, max, newest', () => {
    expect(windowStats(b, 7)).toEqual({ mean: 2500 / 6, min: 100, max: 700, days: 6, latest: 700 });
    expect(windowStats(b, 3)).toMatchObject({ mean: 600, days: 3 });
    expect(windowStats([], 7)).toEqual({ mean: null, min: null, max: null, days: 0, latest: null });
  });

  test('streaks: today in progress does not break it, a miss does', () => {
    expect(goalStreak(b, 400)).toEqual({ current: 4, best: 4 });
    expect(goalStreak(b, 650)).toEqual({ current: 1, best: 1 });
    expect(goalStreak(b, 5000)).toEqual({ current: 0, best: 0 });
    const short = dailyBuckets(totals([800, 800, 800, 800, 800, 800, 100]), 'max', opts(7));
    expect(goalStreak(short, 500)).toEqual({ current: 6, best: 6 }); // today (100) is still in progress
    const broken = dailyBuckets(totals([800, 800, 100, 800, 800, 800, 800]), 'max', opts(7));
    expect(goalStreak(broken, 500)).toEqual({ current: 4, best: 4 });
  });

  test('drift between the first and the last third, steady inside epsilon', () => {
    const up = dailyBuckets(totals([50, 50, 52, 54, 58, 60, 62]), 'max', opts(7));
    expect(drift(up, 2)).toMatchObject({ direction: 'up', first: 50, last: 61 });
    const flat = dailyBuckets(totals([50, 51, 50, 51, 50, 51, 50]), 'max', opts(7));
    expect(drift(flat, 2).direction).toBe('steady');
    const down = dailyBuckets(totals([62, 60, 58, 54, 52, 50, 50]), 'max', opts(7));
    expect(drift(down, 2).direction).toBe('down');
    expect(drift(b.slice(0, 2), 2)).toEqual({
      first: null,
      last: null,
      delta: null,
      direction: null,
    });
  });
});

describe('lines and zones', () => {
  test('a long series is thinned to a few points and keeps the newest', () => {
    const t = Array.from({ length: 200 }, (_, i) => i * MIN);
    const l = toLine({ t, v: t.map((x) => x / MIN), stepMs: MIN }, 40);
    expect(l.t.length).toBeLessThanOrEqual(41);
    expect(l.t[l.t.length - 1]).toBe(199 * MIN);
    expect(toLine(undefined)).toEqual({ t: [], v: [] });
  });

  test('heart-rate zones: time per band from the share of the maximum', () => {
    const z = heartZones({ t: [0, 1, 2, 3, 4], v: [80, 100, 120, 150, 180], stepMs: 5 * MIN }, 200);
    expect(z.ms).toEqual([5 * MIN, 5 * MIN, 5 * MIN, 5 * MIN, 5 * MIN]);
    expect(z.share.reduce((a, x) => a + x, 0)).toBeCloseTo(1);
    expect(heartZones(undefined).total).toBe(0);
  });
});

describe('sleep sessions', () => {
  const at = (h: number, m = 0) => D0 + h * H + m * MIN;

  test('stage words, Apple and generic', () => {
    expect(stageOf('Core')).toBe('core');
    expect(stageOf('asleep_deep')).toBe('deep');
    expect(stageOf('home')).toBeNull();
  });

  test('a night with a short wake-up is one session with its stages', () => {
    const s = sleepSessions(
      {
        t: [at(23), at(23, 30), at(26), at(26, 20), at(29), at(31), at(31, 5)],
        s: ['in_bed', 'core', 'awake', 'deep', 'rem', 'awake', 'home'],
      },
      { tzMin: 0, now: at(33) },
    );
    expect(s).toHaveLength(1);
    expect(s[0].nap).toBe(false);
    expect(s[0].start).toBe(at(23));
    expect(s[0].end).toBe(at(31)); // trailing wake time is cut
    expect(s[0].stagesMs.core).toBe(2.5 * H);
    expect(s[0].stagesMs.deep).toBe(2 * H + 40 * MIN);
    expect(s[0].stagesMs.rem).toBe(2 * H);
    expect(s[0].awakeMs).toBe(20 * MIN);
    expect(s[0].inBedMs).toBe(30 * MIN);
  });

  test('a long wake-up or an unknown state splits the night; a tiny doze is dropped; a nap is a nap', () => {
    const s = sleepSessions(
      {
        t: [at(0), at(2), at(4), at(5), at(5, 5), at(14), at(15)],
        s: ['asleep', 'awake', 'asleep', 'unavailable', 'asleep', 'asleep', 'home'],
      },
      { tzMin: 0, now: at(16) },
    );
    expect(s.map((x) => [x.start, x.end, x.nap])).toEqual([
      [at(0), at(2), false],
      [at(4), at(5), false],
      [at(5, 5), at(15), false],
    ]);
    const doze = sleepSessions({ t: [at(10), at(10, 10)], s: ['asleep', 'home'] }, { tzMin: 0 });
    expect(doze).toEqual([]);
    const nap = sleepSessions({ t: [at(13), at(14, 30)], s: ['asleep', 'home'] }, { tzMin: 0 });
    expect(nap.map((x) => x.nap)).toEqual([true]);
  });

  test('nights add the sessions that end on one day and leave naps out', () => {
    const base = {
      asleepMs: 3 * H,
      inBedMs: 0,
      awakeMs: 0,
      stagesMs: { asleep: 3 * H, core: 0, deep: 0, rem: 0 },
    };
    const n = nightsOf(
      [
        { ...base, start: at(1), end: at(4), nap: false },
        { ...base, start: at(5), end: at(8), nap: false },
        { ...base, start: at(13), end: at(14), nap: true },
        { ...base, start: at(25), end: at(31), nap: false },
      ],
      0,
    );
    expect(n).toEqual([
      { day: D0, asleepMs: 6 * H },
      { day: D0 + DAY, asleepMs: 3 * H },
    ]);
    expect(sleepSessions(undefined)).toEqual([]);
  });
});
